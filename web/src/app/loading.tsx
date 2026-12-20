export default function Loading() {
  return (
    <section aria-busy="true">
      <p>Loading</p>
      <div className="skeleton" aria-hidden="true" />
    </section>
  );
}
