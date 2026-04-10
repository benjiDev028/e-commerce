import { getPasswordStrength } from "../utils/validators";

export default function PasswordStrength({ value }) {
  if (!value) return null;

  const strength = getPasswordStrength(value);
  const levels = { weak: 1, medium: 2, strong: 4 };
  const filled = levels[strength];

  return (
    <div className="auth-pw-strength">
      {[0, 1, 2, 3].map((i) => (
        <div
          key={i}
          className={`auth-pw-strength__bar${i < filled ? ` auth-pw-strength__bar--${strength}` : ""}`}
        />
      ))}
    </div>
  );
}