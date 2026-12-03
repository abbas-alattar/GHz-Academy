// Reasons an admin can give when rejecting a registration payment.
// "label" is what the admin picks; "message" is the sentence the student sees.
export const REJECT_REASONS = [
  { label: "Amount does not match", message: "The amount you paid does not match the course price. Please pay the correct amount and submit the payment again." },
  { label: "Payment not found", message: "We could not find your payment with the reference you gave. Please check the reference number and submit it again." },
  { label: "Receipt or reference unclear", message: "Your receipt or payment reference was unclear or incomplete. Please upload a clear receipt or send the full reference." },
  { label: "Sender name does not match", message: "The sender name on the payment does not match your account. Please send proof that the payment is yours, or pay from your own account." },
  { label: "Duplicate registration", message: "You already have another registration for this course, so this one was closed. Please use your other registration." },
  { label: "Course is full or closed", message: "Registration for this course is closed or the course is full. Any payment you made will be refunded." },
  { label: "Other", message: "" }
];
