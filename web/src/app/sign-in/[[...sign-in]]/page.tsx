import { SignIn } from "@clerk/nextjs";

export default function SignInPage() {
  return (
    <main className="min-h-screen bg-[#f7f3eb] flex flex-col items-center justify-center px-6 py-12">
      <div className="mb-6 text-center">
        <p className="text-xs uppercase tracking-[0.2em] text-[#8b6b4a]">
          Postcard Studio
        </p>
        <h1 className="mt-1 font-serif text-2xl text-[#29221d]">
          Sign in to craft &amp; manage your invitations
        </h1>
      </div>
      <SignIn />
    </main>
  );
}
