import { useEffect, useState } from 'react';
import type { Session, User, AuthError } from '@supabase/supabase-js';
import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { supabase } from '../lib/supabaseClient';
import { uploadImageToR2, deleteImageFromR2 } from '../lib/storageService';
import type { AuthFlow } from '../models/AuthModel';
import { AUTH_WARNINGS } from '../lib/authValidation';

// auth-js builds AuthRetryableFetchError's message from JSON.stringify() of
// the raw (unparsed) fetch Response for any 5xx - a Response has no
// enumerable own properties, so that message is always the literal string
// "{}", regardless of what the server actually said. Surface something a
// user can read instead of that placeholder.
const getAuthErrorMessage = (error: AuthError): string =>
  isAuthRetryableFetchError(error)
    ? 'Something went wrong on our end. Please try again in a moment.'
    : error.message;

// Supabase issues a short-lived access_token (JWT) + refresh_token pair on
// login/signup/OTP-verify. supabase-js persists both to localStorage itself
// and silently refreshes the access token before it expires - we never read
// or parse that token directly. `session`/`user` below (sourced from
// getSession() + onAuthStateChange) are the only access points this hook
// exposes, and that's the full integration; there's no manual JWT handling.
type UserRole = 'user' | 'admin';

// Enforced client-side before image optimization and upload to Cloudflare R2.
export const MAX_AVATAR_BYTES = 15 * 1024 * 1024;

export function useAuthViewModel() {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<UserRole | null>(null);
  // Tracks which user id `role` was last resolved for, rather than a plain
  // boolean set inside the fetch effect - a boolean set via setState *inside*
  // an effect always lags one render behind the render that needs to read it
  // (the effect runs after commit, so its setState only takes effect on the
  // *next* render). Deriving roleLoading straight from user/roleResolvedFor
  // during render instead means it's correct on the very first render where
  // `user` appears, with no lag - which matters here because App.tsx's
  // post-login redirect reads roleLoading on that exact first render to
  // decide whether to wait before routing an admin to /admin-dashboard.
  const [roleResolvedFor, setRoleResolvedFor] = useState<string | null>(null);
  const roleLoading = !!user && roleResolvedFor !== user.id;
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [otpFlow, setOtpFlow] = useState<AuthFlow | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setUser(data.session?.user ?? null);
      setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
      setUser(newSession?.user ?? null);
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  // The profiles table (see admin-roles SQL migration) is the real access
  // control boundary - RLS only lets a user read their own row. This fetch
  // is what turns that row into isAdmin for the UI to react to. maybeSingle()
  // (not single()) so an account whose profile row hasn't been backfilled
  // yet resolves to null instead of throwing - treated as role 'user'.
  useEffect(() => {
    if (!user) {
      setRole(null);
      setRoleResolvedFor(null);
      return;
    }
    let cancelled = false;
    supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          console.error('[useAuthViewModel] profiles role fetch failed:', error, 'for user id', user.id);
        }
        setRole((data?.role as UserRole | undefined) ?? 'user');
        setRoleResolvedFor(user.id);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const clearAuthError = () => setAuthError(null);

  const signUp = async (email: string, password: string, firstName: string, lastName: string) => {
    setAuthError(null);
    const normalizedEmail = email.trim().toLowerCase();
    const { data, error } = await supabase.auth.signUp({
      email: normalizedEmail,
      password,
      options: { data: { first_name: firstName, last_name: lastName } }
    });

    if (error) {
      const msg = error.message.toLowerCase();
      if (
        msg.includes('already') ||
        msg.includes('registered') ||
        msg.includes('exists') ||
        error.status === 422
      ) {
        setAuthError(AUTH_WARNINGS.EMAIL_ALREADY_EXISTS);
      } else {
        setAuthError(getAuthErrorMessage(error));
      }
      return false;
    }

    // When Supabase email confirmation is enabled and the email already exists in auth.users
    // (such as from a previous Google OAuth sign-in or prior registration), GoTrue returns a dummy
    // user object with an empty identities array. Catch this to prevent duplicate account creation
    // and instruct the user to sign in instead.
    if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      setAuthError(AUTH_WARNINGS.EMAIL_ALREADY_EXISTS);
      return false;
    }

    setPendingEmail(normalizedEmail);
    setOtpFlow('signup');
    return true;
  };

  const logIn = async (email: string, password: string) => {
    setAuthError(null);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setAuthError(getAuthErrorMessage(error));
      return false;
    }
    return true;
  };

  const signInWithGoogle = async () => {
    setAuthError(null);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin }
    });
    if (error) setAuthError(getAuthErrorMessage(error));
  };

  const requestPasswordReset = async (email: string) => {
    setAuthError(null);
    const { error } = await supabase.auth.resetPasswordForEmail(email);
    if (error) {
      setAuthError(getAuthErrorMessage(error));
      return false;
    }
    setPendingEmail(email);
    setOtpFlow('recovery');
    return true;
  };

  const verifyOtp = async (token: string) => {
    if (!pendingEmail || !otpFlow) {
      setAuthError('Your session expired. Please start over.');
      return false;
    }
    setAuthError(null);
    const { error } = await supabase.auth.verifyOtp({ email: pendingEmail, token, type: otpFlow });
    if (error) {
      setAuthError(getAuthErrorMessage(error));
      return false;
    }
    return true;
  };

  const resendOtp = async () => {
    if (!pendingEmail || !otpFlow) return false;
    setAuthError(null);
    const { error } =
      otpFlow === 'signup'
        ? await supabase.auth.resend({ type: 'signup', email: pendingEmail })
        : await supabase.auth.resetPasswordForEmail(pendingEmail);
    if (error) {
      setAuthError(getAuthErrorMessage(error));
      return false;
    }
    return true;
  };

  const updatePassword = async (newPassword: string) => {
    setAuthError(null);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      setAuthError(getAuthErrorMessage(error));
      return false;
    }
    setPendingEmail(null);
    setOtpFlow(null);
    return true;
  };

  // Used to finish setting up an account that skipped our signup form
  // entirely (Google OAuth) - fills in the name fields our other flows
  // collect up front, and optionally sets a password so the account can
  // also log in with email/password later.
  const completeProfile = async (firstName: string, lastName: string, password?: string) => {
    setAuthError(null);
    const { error } = await supabase.auth.updateUser({
      data: { first_name: firstName, last_name: lastName },
      ...(password ? { password } : {})
    });
    if (error) {
      setAuthError(getAuthErrorMessage(error));
      return false;
    }
    return true;
  };

  // Profile pictures are uploaded to Cloudflare R2 with automatic 1:1 center crop
  // and WebP downscaling (512x512, ~20-50KB). The previous avatar is cleaned up
  // from R2 using avatar_key to prevent orphaned files.
  const uploadAvatar = async (file: File) => {
    setAuthError(null);
    if (!user) {
      setAuthError('You must be logged in to update your profile picture.');
      return false;
    }
    if (!file.type.startsWith('image/')) {
      setAuthError('Please choose an image file.');
      return false;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setAuthError('That image is too large. Please choose a file under 15 MB.');
      return false;
    }

    try {
      // 1. Upload to Cloudflare R2 (auto-cropped 1:1 square & 512x512 WebP)
      const result = await uploadImageToR2(file, 'avatars');

      // 2. Clean up previous avatar from R2 if one existed to prevent orphaned files
      const previousKey = user.user_metadata?.avatar_key;
      if (previousKey && previousKey !== result.key) {
        deleteImageFromR2(previousKey).catch((err) => {
          console.warn('[useAuthViewModel] Failed to remove previous avatar:', err);
        });
      }

      // 3. Save new public URL and R2 key to user metadata
      const avatarUrl = `${result.publicUrl}?t=${Date.now()}`;
      const { data: updateData, error } = await supabase.auth.updateUser({
        data: {
          avatar_url: avatarUrl,
          avatar_key: result.key,
        },
      });

      if (error) {
        setAuthError(getAuthErrorMessage(error));
        return false;
      }

      if (updateData?.user) {
        setUser(updateData.user);
        // Cascade updated avatar to user's community builds so all published builds show the new photo
        void supabase
          .from('nb_community_builds')
          .update({ author_avatar_url: avatarUrl })
          .eq('user_id', updateData.user.id);
      }

      return true;
    } catch (err: any) {
      console.error('[useAuthViewModel] Avatar upload error:', err);
      setAuthError(err?.message || 'Failed to upload profile picture. Please try again.');
      return false;
    }
  };

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  return {
    session,
    user,
    isLoggedIn: !!session,
    role,
    isAdmin: role === 'admin',
    roleLoading,
    loading,
    authError,
    pendingEmail,
    otpFlow,
    clearAuthError,
    signUp,
    logIn,
    signInWithGoogle,
    requestPasswordReset,
    verifyOtp,
    resendOtp,
    updatePassword,
    completeProfile,
    uploadAvatar,
    signOut
  };
}
