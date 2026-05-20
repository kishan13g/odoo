import { Interaction } from "@web/public/interaction";
import { registry } from "@web/core/registry";

export class WebsiteLogin extends Interaction {
    static selector = ".oe_login_form";
    dynamicContent = {
        ".oe_login_buttons > button[type='submit']": {
            "t-att-disabled": () => false,
        },
    };
}

registry.category("public.interactions.edit").add("website.login", {
    Interaction: WebsiteLogin,
});
