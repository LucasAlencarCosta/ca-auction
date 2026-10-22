import { useTranslation } from 'react-i18next';
import { cx } from '@/shared/lib/cx';

export interface RoleSelectorProps {
  roles: string[];
  value: string;
  onChange: (role: string) => void;
  disabled?: boolean;
}

/** Segmented control to pick the account type (role) on sign-up. Labels come from i18n `auth:roles.<name>`. */
export function RoleSelector({ roles, value, onChange, disabled }: RoleSelectorProps) {
  const { t } = useTranslation('auth');
  return (
    <div className="seg mb24" role="radiogroup" aria-label={t('signUp.roleLabel')} data-testid="auth-role">
      {roles.map((role) => {
        const selected = role === value;
        const choose = () => !disabled && onChange(role);
        return (
          <div
            key={role}
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            className={cx(selected && 'on')}
            style={{ cursor: disabled ? 'not-allowed' : 'pointer' }}
            onClick={choose}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                choose();
              }
            }}
            data-testid={`auth-role-${role}`}
          >
            {t(`roles.${role}.title`, { defaultValue: role })}
            <small>{t(`roles.${role}.subtitle`, { defaultValue: '' })}</small>
          </div>
        );
      })}
    </div>
  );
}
