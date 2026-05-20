import { registry } from "@web/core/registry";

registry.category("web_tour.tours").add("signup_for_logged_in_user", {
    steps: () => [
        {
            content: "Warning notification is shown",
            trigger: ".oe_signup_form p.o_logged_in_warning",
        },
        {
            content: "Submit button is disabled",
            trigger: ".oe_login_buttons > button[type='submit']:disabled",
        },
    ],
});

registry.category("web_tour.tours").add("signup_for_public_user", {
    steps: () => [
        {
            content: "Submit button is enabled for public user",
            trigger: ".oe_login_buttons > button[type='submit']:not(:disabled)",
        },
        {
            content: "No warning shown for public user",
            trigger: "body:not(:has(p.o_logged_in_warning))",
        },
    ],
});

registry.category("web_tour.tours").add("login_for_logged_in_user", {
    steps: () => [
        {
            content: "Warning notification is shown",
            trigger: ".oe_login_form p.o_logged_in_warning",
        },
        {
            content: "Submit button is disabled",
            trigger: ".oe_login_buttons > button[type='submit']:disabled",
        },
    ],
});

registry.category("web_tour.tours").add("login_for_public_user", {
    steps: () => [
        {
            content: "Submit button is enabled for public user",
            trigger: ".oe_login_buttons > button[type='submit']:not(:disabled)",
        },
        {
            content: "No warning shown for public user",
            trigger: "body:not(:has(.oe_login_form p.o_logged_in_warning))",
        },
    ],
});
