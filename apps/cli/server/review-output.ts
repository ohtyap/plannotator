import type { Origin } from "@plannotator/shared/agents";
import type { PlannotatorConfig } from "@plannotator/shared/config";
import {
  composeReviewApprovedMessage,
  getReviewDeniedSuffix,
  LEGACY_REVIEW_APPROVAL_PLACEHOLDER,
} from "@plannotator/shared/prompts";
import { withReviewDirectory } from "@plannotator/shared/review-args";

interface ReviewOutcome {
  approved: boolean;
  feedback: string;
  reviewDirectory?: string;
  annotations: readonly unknown[];
  exit?: boolean;
  /** The review server's marker for the PR-platform status post. */
  platform?: boolean;
}

export interface ReviewOutput {
  decision: "approved" | "annotated" | "dismissed";
  /** The plaintext CLI output, excluding its final console newline. */
  message: string;
  /** Submitted Markdown without the CLI's directory or prompt framing. */
  feedback: string;
}

/**
 * Whether request-changes feedback gets the denied suffix. Everything the
 * reviewer sent does, including feedback with no code annotations (PR
 * description, PR comment and editor comments ride only in `feedback`); the
 * one exception is the platform path's status post, which the review server
 * marks with `platform: true` and which only reports where the review went.
 * Never inferred from an empty annotation list.
 */
export function reviewFeedbackWantsSuffix(result: {
  feedback: string;
  annotations: readonly unknown[];
  platform?: boolean;
}): boolean {
  if (result.platform === true) return false;
  return result.annotations.length > 0 || result.feedback.trim() !== "";
}

export function buildReviewOutput(
  result: ReviewOutcome,
  origin: Origin | undefined,
  config?: PlannotatorConfig,
): ReviewOutput {
  if (result.exit) {
    return {
      decision: "dismissed",
      message: "Review session closed without feedback.",
      feedback: "",
    };
  }
  const submitted = typeof result.feedback === "string" ? result.feedback : "";
  const trimmed = submitted.trim();
  const feedback = !trimmed || result.platform
    || (result.approved && trimmed === LEGACY_REVIEW_APPROVAL_PLACEHOLDER)
    || (result.annotations.length === 0 && trimmed === "# Code Review\n\nNo feedback provided.")
    ? ""
    : submitted;
  const formatted = withReviewDirectory(submitted, result.reviewDirectory);
  if (result.approved) {
    return {
      decision: "approved",
      message: composeReviewApprovedMessage(origin, formatted, config),
      feedback,
    };
  }
  return {
    decision: "annotated",
    // Preserve the newline between the original feedback and suffix console.log
    // calls. PR feedback gets the suffix too; the platform status post does not.
    message: reviewFeedbackWantsSuffix({ ...result, feedback: formatted })
      ? `${formatted}\n${getReviewDeniedSuffix(origin, config)}`
      : formatted,
    feedback,
  };
}

/**
 * Whether this CLI's review consumer delivers approval notes for the origin.
 * Direct review renders notes in both plaintext and JSON messages. The OpenCode
 * bridge also checks the plugin's declared support before advertising this.
 */
export function supportsReviewApprovalNotes(_origin: Origin | undefined): boolean {
  return true;
}
