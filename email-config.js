// EmailJS settings. Email stays off until the public key and service ID are filled in, and a template is only sent once its ID is filled in.
// The public key and the IDs are meant to be visible in the page (they are not passwords).
export const EMAIL_CONFIG = {
  publicKey: "",
  serviceId: "service_aab4c9u",
  templates: {
    welcome: "",    // sent once when a student first opens the portal with a verified email
    received: "",   // "We received your registration"
    receipt: "",    // payment confirmed / enrollment confirmed, with the receipt details
    rejected: ""    // registration not approved
  }
};
