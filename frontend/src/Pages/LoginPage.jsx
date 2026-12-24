import { Link, useLocation, useNavigate } from 'react-router-dom';
import AccountForm from '../components/AccountForm';
import { api } from '../lib/api';

export default function LoginPage() {
  const navigate = useNavigate();
  const { state } = useLocation();

  const signIn = async ({ email, password }) => {
    const { user } = await api('/api/users/login', { method: 'POST', body: { email, password } });
    localStorage.setItem('user', JSON.stringify(user));
    navigate('/dashboard');
  };

  return (
    <AccountForm
      title="Sign in" note={state?.opened && 'Your account is open. Sign in to use it.'}
      fields={['email', 'password']} action="Sign in" onSubmit={signIn}
    >
      New to Stoxly? <Link to="/signup" className="link">Open an account</Link>
    </AccountForm>
  );
}
