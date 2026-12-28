"use client";

import type { ReactNode } from "react";
import { useActionState } from "react";
import { btnDanger, btn } from "./ui";

/** A submit button that asks "Are you sure?" first. */
export function ConfirmButton({
  message,
  children,
  className = btn,
}: {
  message: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="submit"
      className={className}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}

export type DeleteState = { error: string | null };

/** A form button that runs an action, optionally after "Are you sure?", and shows any error. */
export function ActionButton({
  action,
  children,
  confirm,
  className = btn,
}: {
  action: (prev: DeleteState, fd: FormData) => Promise<DeleteState>;
  children: ReactNode;
  confirm?: string;
  className?: string;
}) {
  const [state, formAction, pending] = useActionState(action, { error: null });
  return (
    <form action={formAction}>
      <button
        type="submit"
        className={className}
        disabled={pending}
        onClick={(e) => {
          if (confirm && !window.confirm(confirm)) e.preventDefault();
        }}
      >
        {children}
      </button>
      {state.error && (
        <p role="alert" className="mt-2 rounded-md border border-red-300 bg-red-50 p-2 text-sm text-red-800">
          {state.error}
        </p>
      )}
    </form>
  );
}

/** Delete with confirmation. If the database refuses, shows why and offers Archive. */
export function DeleteControl({
  deleteAction,
  archiveAction,
  noun,
}: {
  deleteAction: (prev: DeleteState, fd: FormData) => Promise<DeleteState>;
  archiveAction?: () => Promise<void>;
  noun: string;
}) {
  const [state, action] = useActionState(deleteAction, { error: null });
  return (
    <div>
      <form action={action}>
        <ConfirmButton message={`Are you sure you want to delete this ${noun}?`} className={btnDanger}>
          Delete
        </ConfirmButton>
      </form>
      {state.error && (
        <div role="alert" className="mt-3 rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          <p>{state.error}</p>
          {archiveAction && (
            <form action={archiveAction} className="mt-2">
              <button type="submit" className={btn}>
                Archive
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
