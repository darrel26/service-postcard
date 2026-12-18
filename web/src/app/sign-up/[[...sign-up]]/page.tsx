import { SignUp } from "@clerk/nextjs";

export default function SignUpPage() {
  return (
    <main className="min-h-screen bg-[#f7f3eb] flex flex-col items-center justify-center px-6 py-12">
      <div className="mb-6 text-center">
        <p className="text-xs uppercase tracking-[0.2em] text-[#8b6b4a]">
          Postcard Studio
        </p>
        <h1 className="mt-1 font-serif text-2xl text-[#29221d]">
          Create your partyholder account
        </h1>
      </div>
      <SignUp />
    </main>
  );
}
