export default function PostcardRevealLoading() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-[#f7f3eb] px-4 py-12 text-[#29221d]">
      <div
        role="status"
        aria-live="polite"
        className="w-full max-w-xl"
      >
        <span className="sr-only">Opening your postcard...</span>
        <div className="relative flex aspect-[5/3] min-h-[264px] sm:min-h-[344px] w-full flex-col items-center justify-center overflow-hidden rounded-[14px] border border-[#dfd4c1] bg-[#fcf9f2] p-6 sm:p-8 shadow-xs">
          <div className="h-3 w-28 rounded-full bg-[#e8dfd0] animate-pulse motion-reduce:animate-none" />
          <div className="mt-4 h-7 w-44 rounded-full bg-[#efe7d8] animate-pulse motion-reduce:animate-none" />
          <div className="mt-8 h-16 w-16 rounded-full bg-[#e3d6c3] animate-pulse motion-reduce:animate-none" />
        </div>
      </div>
    </main>
  );
}
