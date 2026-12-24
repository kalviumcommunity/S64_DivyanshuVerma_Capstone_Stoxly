import { useEffect, useRef, useState } from 'react';
import { API_BASE_URL } from '../lib/api';
import { COIN_STACKS } from '../lib/shares';
import GoogleMark from './GoogleMark';
import { useShell } from './Shell';
import './Form.css';
import './Account.css';

const FIELDS = {
  fullName: { label: 'Full name', autoComplete: 'name' },
  email: { label: 'Email', type: 'email', autoComplete: 'email' },
  password: { label: 'Password', type: 'password' },
  repeat: { label: 'Repeat the password', type: 'password', autoComplete: 'new-password' },
};

function check(values, isNew) {
  const errors = {};
  if ('fullName' in values && !values.fullName.trim()) errors.fullName = 'Enter your name.';
  if (!/^\S+@\S+\.\S+$/.test(values.email.trim())) errors.email = 'Enter an email address, like name@example.com.';
  if (!values.password) errors.password = 'Enter your password.';
  else if (isNew && values.password.length < 8) errors.password = 'Use at least 8 characters.';
  if ('repeat' in values && values.repeat !== values.password) errors.repeat = 'The two passwords are different.';
  return errors;
}

/** The paper slip for signing in and for opening an account. onSubmit(values) may throw; its message is shown. */
export default function AccountForm({ title, note, fields, action, onSubmit, children }) {
  const root = useRef(null);
  const director = useRef(null);
  const { stage, entered } = useShell();
  const returning = useRef(entered);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState(false);
  const isNew = fields.includes('repeat');

  useEffect(() => {
    document.documentElement.dataset.tone = 'dark';
    return () => { delete document.documentElement.dataset.tone; };
  }, []);
  useEffect(() => {
    if (!stage) return undefined;
    const scene = director.current = stage.createAuth(stage, root.current, COIN_STACKS);
    if (!returning.current) scene.hold();
    stage.direct(scene, { duration: returning.current ? 1.1 : 0 });
    if (!returning.current) stage.warm();
    return () => { scene.destroy(); director.current = null; };
  }, [stage]);
  useEffect(() => { if (entered && !returning.current) director.current?.welcome(); }, [entered]);

  const submit = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    const wrong = check(values, isNew);
    setErrors(wrong);
    if (Object.keys(wrong).length) {
      form.elements[Object.keys(wrong)[0]].focus();
      return;
    }
    setBusy(true);
    try {
      await onSubmit({ ...values, email: values.email.trim() });
    } catch (error) {
      setErrors({ form: error.message });
      setBusy(false);
    }
  };

  const look = (away) => director.current?.lookAway(away);
  return (
    <main ref={root} className="account" data-returning={returning.current || undefined}>
      <div className="slip" data-slip>
        <h1>{title}</h1>
        {note && <p role="status">{note}</p>}
        <a href={`${API_BASE_URL}/auth/google`} className="google"><GoogleMark /> Continue with Google</a>
        <p className="or">or with your email</p>
        <form noValidate onSubmit={submit} onInput={() => director.current?.tap()}>
          {fields.map((name) => {
            const { label, type = 'text', autoComplete = isNew ? 'new-password' : 'current-password' } = FIELDS[name];
            const secret = type === 'password';
            return (
              <div key={name} className="account-field">
                <label className="field">
                  {label}
                  <input
                    name={name} type={secret && shown ? 'text' : type} autoComplete={autoComplete}
                    aria-invalid={Boolean(errors[name])} aria-describedby={`${name}-error`}
                    onFocus={() => look(secret && !shown)} onBlur={() => look(false)}
                  />
                </label>
                {name === 'password' && (
                  <button
                    type="button" className="link" aria-pressed={shown}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => { setShown(!shown); look(shown); }}
                  >
                    {shown ? 'Hide' : 'Show'}<span className="visually-hidden"> password</span>
                  </button>
                )}
                <p id={`${name}-error`} className="form-error" role="alert">{errors[name]}</p>
              </div>
            );
          })}
          <p className="form-error" role="alert">{errors.form}</p>
          <button className="button" aria-busy={busy || undefined} disabled={busy}>{busy ? 'One moment' : action}</button>
        </form>
        <p>{children}</p>
      </div>
    </main>
  );
}
