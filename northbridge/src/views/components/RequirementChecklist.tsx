import React from 'react';
import type { FieldRequirement } from '../../lib/authValidation';

interface RequirementChecklistProps {
  value: string;
  requirements: FieldRequirement[];
}

export const RequirementChecklist: React.FC<RequirementChecklistProps> = ({ value, requirements }) => {
  if (!value) return null;

  return (
    <ul className="requirement-list">
      {requirements.map((req) => {
        const met = req.test(value);
        return (
          <li key={req.key} className={met ? 'requirement-met' : 'requirement-unmet'}>
            <span className="requirement-icon">{met ? '✓' : '✕'}</span>
            {req.label}
          </li>
        );
      })}
    </ul>
  );
};

interface ConfirmPasswordFeedbackProps {
  password: string;
  confirmPassword: string;
}

export const ConfirmPasswordFeedback: React.FC<ConfirmPasswordFeedbackProps> = ({
  password,
  confirmPassword,
}) => {
  if (!confirmPassword) return null;

  const matches = Boolean(password && confirmPassword === password);

  return (
    <ul className="requirement-list confirm-password-feedback">
      <li className={matches ? 'requirement-met' : 'requirement-unmet'}>
        <span className="requirement-icon">{matches ? '✓' : '✕'}</span>
        {matches ? 'Passwords match' : 'Passwords do not match'}
      </li>
    </ul>
  );
};
