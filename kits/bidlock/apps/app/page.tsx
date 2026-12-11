import Workbench from "@/components/workbench";

// Server actions on this page call Lamatic flows that read whole documents.
export const maxDuration = 300;

export default function Page() {
  return <Workbench />;
}
