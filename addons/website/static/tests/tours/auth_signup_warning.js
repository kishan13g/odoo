import { registerWebsitePreviewTour } from "@website/js/tours/tour_utils";

registerWebsitePreviewTour(
    "auth_signup_warning_hidden_in_edit_mode",
    {
        url: "/web/signup",
        edition: true,
    },
    () => [
        {
            content: "The signup warning should be hidden in edit mode",
            trigger: ":iframe .oe_signup_form:has(.o_logged_in_warning.css_editable_mode_hidden)",
        },
        {
            content: "The signup button should be enabled in edit mode",
            trigger: ":iframe .oe_login_buttons > button[type='submit']:not([disabled])",
        },
    ]
);
