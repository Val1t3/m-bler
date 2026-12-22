import { Component, type ReactNode } from 'react'

interface ViewErrorBoundaryProps {
  /** Shown instead of the view once it has failed. */
  fallback: ReactNode
  children: ReactNode
}

/** Keeps the rest of the app usable when a view fails to load or to render (e.g. its chunk is unreachable). */
export class ViewErrorBoundary extends Component<ViewErrorBoundaryProps, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }

  render(): ReactNode {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}
