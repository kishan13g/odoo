import { Interaction } from "@web/public/interaction";
import { registry } from "@web/core/registry";

export class WebsiteSignup extends Interaction {
    static selector = ".oe_signup_form";
    dynamicContent = {
        ".oe_login_buttons > button[type='submit']": {
            "t-att-disabled": () => false,
        },
    };
}

registry.category("public.interactions.edit").add("website.signup", {
    Interaction: WebsiteSignup,
});
