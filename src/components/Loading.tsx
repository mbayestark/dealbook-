// Loading states: a branded splash while the session starts, then skeletons shaped like each screen.

export function Splash() {
  return (
    <div role="status" aria-label="Chargement" className="fade-in grid min-h-dvh place-items-center bg-paper">
      <div className="flex flex-col items-center gap-4">
        <div className="grid size-16 place-items-center rounded-2xl text-2xl font-bold text-white shadow-lg" style={{ background: "var(--accent)" }}>D</div>
        <p className="text-lg font-bold tracking-wide">Dealbook</p>
        <div className="h-1 w-32 overflow-hidden rounded-full bg-line"><div className="splash-bar h-full w-1/3 rounded-full" style={{ background: "var(--accent)" }} /></div>
      </div>
    </div>
  );
}

const Line = ({ w, h = "h-4" }: { w: string; h?: string }) => <div className={`skeleton ${h} ${w}`} />;

function Shell({ children }: { children: React.ReactNode }) {
  return <div role="status" aria-label="Chargement" aria-busy="true" className="fade-in">{children}</div>;
}

function Row() {
  return (
    <div className="flex items-center gap-3 border-t border-line px-4 py-3 first:border-t-0">
      <div className="skeleton h-12 w-16 shrink-0 rounded-lg" />
      <div className="flex-1 space-y-2"><Line w="w-3/4" /><Line w="w-1/2" h="h-3" /></div>
      <div className="skeleton hidden h-6 w-28 rounded-full sm:block" />
    </div>
  );
}

export function TodaySkeleton() {
  return (
    <Shell>
      <Line w="w-56" h="h-7" /><div className="mt-2"><Line w="w-40" /></div>
      <div className="mt-4 grid grid-cols-3 gap-2 sm:w-96">{[0, 1, 2].map((i) => <div key={i} className="card space-y-2 px-3 py-3"><Line w="w-8" h="h-6" /><Line w="w-16" h="h-3" /></div>)}</div>
      <div className="mt-6"><Line w="w-32" h="h-5" /></div>
      <div className="card mt-2 overflow-hidden">{[0, 1, 2].map((i) => <Row key={i} />)}</div>
      <div className="mt-6"><Line w="w-28" h="h-5" /></div>
      <div className="card mt-2 overflow-hidden">{[0, 1].map((i) => <Row key={i} />)}</div>
    </Shell>
  );
}

export function BoardSkeleton() {
  return (
    <Shell>
      <Line w="w-36" h="h-7" />
      <div className="mt-4 flex gap-3 overflow-hidden">
        {[3, 2, 2, 1].map((n, c) => (
          <div key={c} className="w-72 shrink-0 space-y-2 rounded-2xl border border-line bg-white/60 p-2">
            <div className="px-1 py-1"><Line w="w-24" /></div>
            {Array.from({ length: n }, (_, i) => <div key={i} className="card space-y-2 p-3"><Line w="w-5/6" /><Line w="w-1/2" h="h-3" /><div className="skeleton h-8 w-full" /></div>)}
          </div>
        ))}
      </div>
    </Shell>
  );
}

export function CardsSkeleton() {
  return (
    <Shell>
      <Line w="w-28" h="h-7" />
      <div className="skeleton mt-4 h-11 w-full rounded-lg" />
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => <div key={i} className="card overflow-hidden"><div className="skeleton aspect-[16/10] w-full rounded-none" /><div className="space-y-2 p-3"><Line w="w-2/3" /><div className="flex gap-2"><div className="skeleton h-5 w-16 rounded-full" /><div className="skeleton h-5 w-20 rounded-full" /></div><Line w="w-5/6" h="h-3" /></div></div>)}
      </div>
    </Shell>
  );
}

export function ListSkeleton() {
  return (
    <Shell>
      <Line w="w-32" h="h-7" />
      <div className="skeleton mt-4 h-11 w-full max-w-md rounded-lg" />
      <div className="card mt-4 overflow-hidden">{[0, 1, 2, 3, 4].map((i) => <div key={i} className="space-y-2 border-t border-line px-4 py-3 first:border-t-0"><Line w="w-48" /><Line w="w-32" h="h-3" /></div>)}</div>
    </Shell>
  );
}

export function DetailSkeleton() {
  return (
    <Shell>
      <Line w="w-20" h="h-3" />
      <div className="mt-2"><Line w="w-3/4" h="h-7" /></div>
      <div className="mt-2 flex gap-2"><div className="skeleton h-6 w-28 rounded-full" /><Line w="w-48" h="h-4" /></div>
      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">{[0, 1, 2].map((i) => <div key={i} className="card space-y-3 p-5"><Line w="w-40" h="h-5" /><Line w="w-full" /><Line w="w-2/3" /></div>)}</div>
        <div className="card space-y-4 p-5"><Line w="w-24" h="h-5" />{[0, 1, 2, 3].map((i) => <div key={i} className="space-y-2"><Line w="w-20" h="h-3" /><div className="skeleton h-11 w-full rounded-lg" /></div>)}</div>
      </div>
    </Shell>
  );
}
