import Link from "next/link";

type Props = { page: number; pageSize: number; total: number; hrefFor: (page: number) => string };

/** Previous, the pages near the current one, and Next. Nothing is shown when everything fits on one page. */
export function Pagination({ page, pageSize, total, hrefFor }: Props) {
  const last = Math.max(1, Math.ceil(total / pageSize));
  if (last <= 1) return null;
  const pages: number[] = [];
  for (let number = Math.max(1, page - 2); number <= Math.min(last, page + 2); number += 1) pages.push(number);
  return (
    <nav aria-label="Pagination" className="pagination">
      <ul>
        {page > 1 ? (
          <li>
            <Link href={hrefFor(page - 1)}>Previous</Link>
          </li>
        ) : null}
        {pages.map((number) => (
          <li key={number}>
            {number === page ? (
              <span aria-current="page">{`Page ${number}`}</span>
            ) : (
              <Link href={hrefFor(number)} aria-label={`Page ${number}`}>
                {number}
              </Link>
            )}
          </li>
        ))}
        {page < last ? (
          <li>
            <Link href={hrefFor(page + 1)}>Next</Link>
          </li>
        ) : null}
      </ul>
    </nav>
  );
}
