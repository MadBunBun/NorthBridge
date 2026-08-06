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
