export default function PostcardRevealLoading() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center overflow-x-clip bg-[#f7f3eb] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2.5rem,env(safe-area-inset-bottom))] text-[#29221d]">
      <div
        role="status"
        aria-live="polite"
        className="w-full max-w-xl"
      >
        <span className="sr-only">Opening your postcard...</span>
        <div className="relative flex aspect-[5/3] min-h-[200px] sm:min-h-[344px] w-full flex-col items-center justify-center overflow-hidden rounded-[14px] border border-[#dfd4c1] bg-[#fcf9f2] p-5 sm:p-8 shadow-xs">
          <div className="h-3 w-28 rounded-full bg-[#e8dfd0] animate-pulse motion-reduce:animate-none" />
          <div className="mt-3 sm:mt-4 h-6 sm:h-7 w-40 sm:w-44 rounded-full bg-[#efe7d8] animate-pulse motion-reduce:animate-none" />
          <div className="mt-6 sm:mt-8 h-14 w-14 sm:h-16 sm:w-16 rounded-full bg-[#e3d6c3] animate-pulse motion-reduce:animate-none" />
        </div>
      </div>
    </main>
  );
}
