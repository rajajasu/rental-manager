import { RowList } from "./ui";
import { displayName, signedUrl } from "@/lib/files";

/** Links to private files. Each link is valid for only a few minutes. */
export function FileLinks({
  files,
  empty,
}: {
  files: { key: string; path: string; name?: string }[];
  empty: string;
}) {
  return (
    <RowList
      empty={empty}
      items={files.map((f) => ({
        key: f.key,
        left: (
          <a href={signedUrl(f.path)} target="_blank" rel="noopener" className="text-blue-700 hover:underline">
            {f.name ?? displayName(f.path)}
          </a>
        ),
        right: "Link works for 5 minutes",
      }))}
    />
  );
}
