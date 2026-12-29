import { useEffect } from "react";

/** Names the browser tab once the data knows the name, e.g. "Virat Kohli". */
export function useTitle(title: string | null | undefined) {
  useEffect(() => {
    if (title) document.title = `${title} | openIPL`;
  }, [title]);
}
