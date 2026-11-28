// What a page shows when there is nothing to show, or when something went wrong.
// Notice is the one shared empty and error block: a short title, one line of detail, one action.
// Boundary catches a crash while drawing a page, so one broken view never blanks the whole app.
// A crashed page offers Try again, which redraws it, and a way back to the overview.
// Error text is shown as plain text only, so a crafted message cannot inject markup.
import { Component, type ReactNode } from "react";
import { Icon, visible } from "./ui";

const WARN = "M8 1.8 15 14H1zM8 6.5V10M8 11.8v.4";

export function Notice({ title, detail, tone = "empty", action }: {
  title: string; detail?: string; tone?: "empty" | "error"; action?: ReactNode;
}) {
  return (
    <div className={`notice notice-${tone}`} role={tone === "error" ? "alert" : undefined}>
      {tone === "error" && <Icon path={WARN} size={18} />}
      <div className="notice-body">
        <p className="notice-title">{title}</p>
        {detail && <p className="notice-detail">{visible(detail)}</p>}
      </div>
      {action}
    </div>
  );
}

export const Retry = ({ onClick, label = "Try again" }: { onClick: () => void; label?: string }) => (
  <button type="button" className="btn btn-secondary btn-small" onClick={onClick}>{label}</button>
);

export class Boundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) { return { error }; }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <section className="panel">
        <Notice tone="error" title="This page could not be drawn" detail={this.state.error.message}
          action={<span className="notice-actions">
            <a className="btn btn-secondary btn-small" href="#/">Overview</a>
            <Retry onClick={() => this.setState({ error: null })} />
          </span>} />
      </section>
    );
  }
}
