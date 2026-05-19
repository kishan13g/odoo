import { onWillStart } from "@odoo/owl";
import { MegaMenuOption } from "@website/builder/plugins/options/mega_menu_option";
import { useService } from "@web/core/utils/hooks";
import { patch } from "@web/core/utils/patch";

patch(MegaMenuOption.prototype, {
    setup() {
        this.orm = useService("orm");
        this.website = useService('website');
        super.setup();
        this.productCategories = [];

        onWillStart(async () => {
<<<<<<< 157c18e17ad724efe8b45febd6cc141934477065
            this.productCategories = await this.orm.call("product.public.category", "search", [[
                "|",
                ["website_id", "=", false],
                ["website_id", "=", this.website.currentWebsiteId],
            ]]);
||||||| 3edf9431465ea4a73755eb0439fb397e5af180a4
            this.productCategories = await this.orm.call("product.public.category", "search", [[]]);
=======
            this.productCategories = await this.orm.call("product.public.category", "search", [[
                ["has_published_products", "=", true],
            ]]);
>>>>>>> d8da123b39d2cd26fd3ae2fd5b4bfb559b4a91eb
        });
    },
});
