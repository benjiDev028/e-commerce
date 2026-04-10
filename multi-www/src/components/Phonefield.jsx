import { formatPhone } from "../utils/validators";
import Field from "./Field";

export default function PhoneField({ register, error }) {
  const handleInput = (e) => {
    e.target.value = formatPhone(e.target.value);
  };

  return (
    <Field label="Téléphone" id="phone" error={error?.message}>
      <div className={`auth-phone${error ? " auth-phone--error" : ""}`}>
        <span className="auth-phone__prefix">+1</span>
        <input
          id="phone"
          type="tel"
          placeholder="(514) 000-0000"
          className="auth-phone__input"
          onInput={handleInput}
          {...register("phone")}
        />
      </div>
    </Field>
  );
}