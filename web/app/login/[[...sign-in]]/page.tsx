import { SignIn } from '@clerk/nextjs';

export default function LoginPage() {
  return <div className="auth-clerk-card">
    <SignIn routing="path" path="/login" signUpUrl="/signup" fallbackRedirectUrl="/" />
    <p className="auth-disclaimer">Local testing only — please don't add real banking information yet.</p>
  </div>;
}
