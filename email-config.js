// EmailJS settings. Leave these empty to keep email switched off; nothing is sent until all three parts are filled.
// The public key and the IDs are meant to be visible in the page (they are not passwords).
export const EMAIL_CONFIG = {
  publicKey: "",
  serviceId: "",
  templates: {
    received: "",   // "We received your registration"
    receipt: "",    // payment confirmed / enrollment confirmed, with the receipt details
    rejected: ""    // registration not approved
  }
};
