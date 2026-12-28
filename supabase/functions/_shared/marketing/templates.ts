// Ready-made promotional emails the admin can start from and then change freely.
import type { Role } from "./audience.ts";
import type { Design } from "./render.ts";

export type CampaignTemplate = {
  id: string; name: string; type: string; subject: string; preview_text: string;
  roles: Role[]; link: { name: string; url: string }; design: Design;
};

const list = (items: string[]) => `<ul>${items.map((item) => `<li>${item}</li>`).join("")}</ul>`;
const p = (...lines: string[]) => lines.map((line) => `<p>${line}</p>`).join("");
const ALL: Role[] = ["customer", "nurse", "doctor", "pharmacy", "lab"];

export const CAMPAIGN_TEMPLATES: CampaignTemplate[] = [
  {
    id: "general", name: "MyPakLabs General Healthcare Promotion", type: "General Promotion",
    subject: "Discover Better Healthcare with MyPakLabs!",
    preview_text: "Explore healthcare services and exclusive offers on MyPakLabs.",
    roles: ["customer"], link: { name: "Home", url: "/" },
    design: {
      heading: "Welcome to MyPakLabs!", subheading: "Your healthcare journey just became easier.",
      body_html: p("Dear {{first_name}},", "With MyPakLabs, you can discover and access a wide range of healthcare services from one convenient platform.", "<b>Explore:</b>")
        + list(["Diagnostic Laboratory Tests.", "Doctor Appointments.", "Home Nursing Services.", "Pharmacy Services.", "Healthcare Discounts and Offers."])
        + p("Enjoy convenient access to trusted healthcare providers and discover available promotional discounts.", "Thank you for choosing MyPakLabs."),
      cta_text: "Explore MyPakLabs", signoff: "MyPakLabs Team",
    },
  },
  {
    id: "nurse", name: "MyPakLabs Nurse Partner Update", type: "Nurse Promotion",
    subject: "Grow Your Nursing Services with MyPakLabs!",
    preview_text: "Discover new opportunities and updates for nursing partners.",
    roles: ["nurse"], link: { name: "Nurse Dashboard", url: "/nurse-dashboard" },
    design: {
      heading: "Grow Your Nursing Services", subheading: "The latest updates from MyPakLabs",
      body_html: p("Dear {{first_name}},", "We are excited to share the latest updates from MyPakLabs!", "MyPakLabs is helping connect nursing professionals with customers looking for reliable home healthcare services.", "<b>As a registered nursing partner, you can:</b>")
        + list(["Receive new service booking requests.", "Manage your nursing profile.", "Update your availability.", "Manage appointments.", "Track booking history.", "Grow your professional reach."])
        + p("Stay active on your MyPakLabs account and make the most of new opportunities.", "Thank you for being part of MyPakLabs."),
      cta_text: "Open Nurse Dashboard", signoff: "MyPakLabs Partner Team",
    },
  },
  {
    id: "doctor", name: "MyPakLabs Doctor Partner Update", type: "Doctor Promotion",
    subject: "Expand Your Practice with MyPakLabs!",
    preview_text: "Explore new opportunities and platform updates for doctors.",
    roles: ["doctor"], link: { name: "Doctor Dashboard", url: "/doctor-dashboard" },
    design: {
      heading: "Expand Your Practice", subheading: "New opportunities and platform updates for doctors",
      body_html: p("Dear Dr. {{first_name}},", "We appreciate your partnership with MyPakLabs.", "We are continuously improving our platform to help healthcare professionals connect with patients and manage their services more conveniently.", "<b>With your Doctor Dashboard, you can:</b>")
        + list(["Manage your professional profile.", "Receive appointment requests.", "Manage in-clinic appointments.", "Offer video consultations.", "Update your availability.", "Track booking history.", "Connect with more patients."])
        + p("Log in to explore the latest features and updates.", "Thank you for being a valued MyPakLabs Doctor Partner."),
      cta_text: "Open Doctor Dashboard", signoff: "MyPakLabs Team",
    },
  },
  {
    id: "pharmacy", name: "MyPakLabs Pharmacy Partner Update", type: "Pharmacy Promotion",
    subject: "Grow Your Pharmacy with MyPakLabs!",
    preview_text: "Discover new opportunities for your pharmacy.",
    roles: ["pharmacy"], link: { name: "Pharmacy Dashboard", url: "/pharmacy-dashboard" },
    design: {
      heading: "Grow Your Pharmacy", subheading: "New opportunities for your pharmacy",
      body_html: p("Dear {{first_name}},", "Thank you for being part of the MyPakLabs healthcare network.", "We are continuously improving our pharmacy services to make medicine ordering and prescription management more convenient.", "<b>Your Pharmacy Dashboard allows you to:</b>")
        + list(["Manage pharmacy information.", "Receive medicine orders.", "Review uploaded prescriptions.", "Manage customer requests.", "Update pharmacy availability.", "Track orders and booking history."])
        + p("Stay connected and explore the latest platform features.", "We look forward to growing together."),
      cta_text: "Open Pharmacy Dashboard", signoff: "MyPakLabs Pharmacy Partner Team",
    },
  },
  {
    id: "lab", name: "MyPakLabs Laboratory Partner Update", type: "Laboratory Promotion",
    subject: "Grow Your Laboratory Business with MyPakLabs!",
    preview_text: "Manage test prices, bookings and customers through your laboratory dashboard.",
    roles: ["lab"], link: { name: "Laboratory Dashboard", url: "/lab-dashboard" },
    design: {
      heading: "Grow Your Laboratory Business", subheading: "Your Laboratory Partner Portal keeps improving",
      body_html: p("Dear {{first_name}},", "We are pleased to have your laboratory as part of the MyPakLabs healthcare network.", "We are continuously improving our Laboratory Partner Portal to make laboratory management easier.", "<b>Through your dedicated Laboratory Dashboard, you can:</b>")
        + list(["Manage your laboratory profile.", "Add and update diagnostic tests.", "Set test prices and discounts.", "Receive and accept bookings.", "Manage sample collection.", "Upload laboratory reports.", "Monitor commissions and earnings.", "Manage multiple branches."])
        + p("Log in to explore the latest improvements and manage your laboratory services.", "Thank you for your partnership."),
      cta_text: "Open Laboratory Dashboard", signoff: "MyPakLabs Laboratory Partner Team",
    },
  },
  {
    id: "feature", name: "MyPakLabs New Feature Announcement", type: "New Feature Announcement",
    subject: "New Update! Discover What's New on MyPakLabs.",
    preview_text: "Explore our latest features and improvements.",
    roles: ALL, link: { name: "Home", url: "/" },
    design: {
      heading: "We have exciting news!", subheading: "Discover what's new on MyPakLabs",
      body_html: p("Dear {{first_name}},", "MyPakLabs is continuously introducing new features to improve your healthcare experience."),
      feature_heading: "Your new feature title", feature_description: "Describe the new feature here.",
      extra_html: p("Explore the new update and discover how MyPakLabs is making healthcare more accessible and convenient.", "Thank you for being part of MyPakLabs."),
      cta_text: "Explore New Features", signoff: "MyPakLabs Team",
    },
  },
  {
    id: "discount", name: "Healthcare Special Discount Campaign", type: "Healthcare Discount",
    subject: "Special Healthcare Offers – Save More with MyPakLabs!",
    preview_text: "Discover available discounts on selected healthcare services.",
    roles: ["customer"], link: { name: "Offers and Discounts", url: "/health-packages" },
    design: {
      heading: "Your healthcare deserves convenience and value!", subheading: "Special promotional offers on MyPakLabs",
      body_html: p("Dear {{first_name}},", "Explore special promotional offers available through MyPakLabs."),
      offer_heading: "Special Offer", discount: "20", offer_description: "Describe the offer here.", offer_expiry: "",
      extra_html: p("Discover participating healthcare providers and available services."),
      cta_text: "Explore Offers", signoff: "MyPakLabs Team",
    },
  },
  {
    id: "partner", name: "Join MyPakLabs Healthcare Network", type: "Partner Recruitment",
    subject: "Become a MyPakLabs Healthcare Partner!",
    preview_text: "Join our growing healthcare network.",
    roles: ["customer"], link: { name: "Join as Doctor", url: "/join-as-doctor" },
    design: {
      heading: "Become a MyPakLabs Healthcare Partner", subheading: "Join our growing healthcare network",
      body_html: p("Dear {{first_name}},", "Are you a healthcare professional or healthcare service provider?", "MyPakLabs invites doctors, nurses, pharmacies and diagnostic laboratories to become part of our growing healthcare network.", "<b>Benefits include:</b>")
        + list(["Dedicated professional dashboard.", "Online booking management.", "Greater customer visibility.", "Digital service management.", "Promotional opportunities.", "Convenient partner management."])
        + p("Join MyPakLabs and expand your healthcare services."),
      cta_text: "Become a Partner", signoff: "MyPakLabs Team",
    },
  },
];

export const CAMPAIGN_TYPES = [
  "General Promotion", "New Feature Announcement", "Healthcare Discount", "New Service Launch", "Laboratory Promotion",
  "Doctor Promotion", "Nurse Promotion", "Pharmacy Promotion", "Partner Recruitment", "Important Platform Update", "Special Offer",
];
