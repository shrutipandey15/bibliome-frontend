import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

/** The latest echoes about one book, on its page. `fetcher` is the member's feed or
 *  the open one. Says nothing when there are none, or when it can't tell. */
export default function BookEchoes({ title, author, fetcher }) {
  const [echoes, setEchoes] = useState([]);
  useEffect(() => {
    let live = true;
    setEchoes([]);
    if (title) fetcher({ bookTitle: title, bookAuthor: author, limit: 3 }).then((f) => { if (live) setEchoes(f?.echoes || []); }).catch(() => {});
    return () => { live = false; };
  }, [title, author, fetcher]);
  if (!echoes.length) return null;
  return (
    <section className="bk-section" aria-labelledby="ab-echo-h">
      <h2 className="bk-label" id="ab-echo-h">Echoes from readers</h2>
      {echoes.map((e) => (
        <div key={e.id} className="ab-echo">
          <p className="bk-quote">{e.body}</p>
          <p className="bk-muted bk-small">@{e.handle} · <Link to={`/echoes?echo=${e.id}`}>Read and reply</Link></p>
        </div>
      ))}
    </section>
  );
}
