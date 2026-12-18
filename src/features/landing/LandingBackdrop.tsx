export function LandingBackdrop() {
  return (
    <>
      <div aria-hidden="true" className="lp-layer lp-layer-space" />
      <img
        src="/landing/megathron.webp"
        alt=""
        aria-hidden="true"
        width={512}
        height={512}
        loading="eager"
        fetchPriority="high"
        className="lp-ship lp-ship-right"
      />
    </>
  );
}
