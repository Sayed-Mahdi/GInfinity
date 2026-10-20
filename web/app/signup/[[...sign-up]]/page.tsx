import { SignUp } from '@clerk/nextjs';

export default function SignUpPage() {
  return <div className="auth-clerk-card">
    <SignUp routing="path" path="/signup" signInUrl="/login" fallbackRedirectUrl="/" />
    <p className="auth-disclaimer">Verify your email or use Google sign-in to create your workspace.</p>
  </div>;
}
