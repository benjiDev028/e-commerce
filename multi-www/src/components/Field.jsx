export default function Field({ label, id, error, children }) {
  return (
    <div className="auth-field">
      <label htmlFor={id} className="auth-field__label">{label}</label>
      {children}
      {error && <p className="auth-field__error">{error}</p>}
    </div>
  );
}