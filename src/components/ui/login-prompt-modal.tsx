"use client";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export function LoginPromptModal({
  open,
  onOpenChange,
  onProceed,
  action = "save",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onProceed: () => void;
  action?: "save" | "vote" | "comment";
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-primary">Login required</DialogTitle>
          <DialogDescription>
            Sign in to{" "}
            {action === "vote"
              ? "vote on captions"
              : action === "comment"
                ? "comment on posts"
                : "save captions"}{" "}
            and keep your favorites with you. You&apos;ll return right here after logging in.
          </DialogDescription>
        </DialogHeader>

        <DialogFooter className="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="border-border bg-background text-foreground hover:bg-accent"
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={onProceed}
            className="bg-primary text-primary-foreground hover:bg-primary/90 focus:ring-primary/30"
          >
            Sign in
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

