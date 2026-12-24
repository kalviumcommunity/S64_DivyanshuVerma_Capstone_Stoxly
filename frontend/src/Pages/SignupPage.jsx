import { Link, useNavigate } from 'react-router-dom';
import AccountForm from '../components/AccountForm';
import { api } from '../lib/api';

export default function SignupPage() {
  const navigate = useNavigate();

  const open = async ({ fullName, email, password }) => {
    await api('/api/users', { method: 'POST', body: { fullName: fullName.trim(), email, password } });
    navigate('/login', { state: { opened: true } });
  };

  return (
    <AccountForm title="Open an account" fields={['fullName', 'email', 'password', 'repeat']} action="Open an account" onSubmit={open}>
      Already have one? <Link to="/login" className="link">Sign in</Link>
    </AccountForm>
  );
}
