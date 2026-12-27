// What a page shows when there is nothing to show, or when something went wrong.
// Notice is the one shared empty and error block: a short title, one line of detail, one action.
// Boundary catches a crash while drawing a page, so one broken view never blanks the whole app.
// A crashed page offers Try again, which redraws it, and a way back to the front page.
// Error text is shown as plain text only, so a crafted message cannot inject markup.
import { Component, type ReactNode } from "react";
import { InboxIcon, TriangleAlertIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { visible } from "./ui";

export function Notice({ title, detail, tone = "empty", action, plain = false }: {
  title: string; detail?: string; tone?: "empty" | "error"; action?: ReactNode; plain?: boolean;
}) {
  return (
    <Empty role={tone === "error" ? "alert" : undefined} className={plain ? "items-start px-0 py-4 text-left" : undefined}>
      <EmptyHeader className={plain ? "max-w-full items-start gap-1" : undefined}>
        {!plain && <EmptyMedia variant="icon">{tone === "error" ? <TriangleAlertIcon className="text-warn" /> : <InboxIcon />}</EmptyMedia>}
        <EmptyTitle>{title}</EmptyTitle>
        {detail && <EmptyDescription>{visible(detail)}</EmptyDescription>}
      </EmptyHeader>
      {action && <EmptyContent className="flex-row justify-center">{action}</EmptyContent>}
    </Empty>
  );
}

export const Retry = ({ onClick }: { onClick: () => void }) => <Button variant="secondary" onClick={onClick}>Try again</Button>;

export class Boundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) { return { error }; }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <Card>
        <Notice tone="error" title="This page could not be drawn" detail={this.state.error.message}
          action={<><a className={buttonVariants({ variant: "ghost" })} href="#/">Front page</a><Retry onClick={() => this.setState({ error: null })} /></>} />
      </Card>
    );
  }
}
