import { signIn, signUp } from "./actions";

const messages: Record<string, string> = {
  signin: "That email and password didn't match.",
  signup: "We couldn't create that account. Passwords need at least 8 characters.",
  link: "That sign-in link has expired. Try again.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const error = typeof params.error === "string" ? messages[params.error] : undefined;
  const sent = params.sent === "1";
  const confirmed = params.confirmed === "1";

  return (
    <main className="min-h-screen grid place-items-center px-5">
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-2 mb-8">
          <div className="h-9 w-9 rounded-xl bg-spruce grid place-items-center text-gold font-bold">K</div>
          <span className="text-xl font-bold text-ink">Keyring</span>
        </div>
        <form className="card space-y-4">
          <h1 className="text-lg font-semibold text-ink">Sign in</h1>
          {error && <p className="text-sm text-red-700 bg-red-50 rounded-lg px-3 py-2">{error}</p>}
          {sent && (
            <p className="text-sm text-spruce bg-spruce/10 rounded-lg px-3 py-2">
              Check your email for a link to finish creating your account.
            </p>
          )}
          {confirmed && (
            <p className="text-sm text-spruce bg-spruce/10 rounded-lg px-3 py-2">
              Your email is confirmed. Sign in with your password.
            </p>
          )}
          <label className="field">
            <span>Email</span>
            <input name="email" type="email" autoComplete="email" required />
          </label>
          <label className="field">
            <span>Password</span>
            <input name="password" type="password" autoComplete="current-password" minLength={8} required />
          </label>
          <button formAction={signIn} className="btn-primary w-full">Sign in</button>
          <button formAction={signUp} className="btn-quiet w-full">Create an account</button>
        </form>
      </div>
    </main>
  );
}
