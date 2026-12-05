export function IPhoneFrame({ children, docked = false }: { children: React.ReactNode; docked?: boolean }) {
  return (
    <div className={docked ? "iphone docked" : "iphone"}>
      <div className="island" aria-hidden />
      <div className="iphone-screen">{children}</div>
    </div>
  );
}
