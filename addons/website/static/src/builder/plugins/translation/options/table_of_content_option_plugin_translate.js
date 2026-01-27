import { registry } from "@web/core/registry";
import { TableOfContentOptionPlugin } from "../../options/table_of_content_option_plugin";

export class TranslateTableOfContentOptionPlugin extends TableOfContentOptionPlugin {
    getNavbarContainer(tableOfContentEl) {
        const container = super.getNavbarContainer(tableOfContentEl);
        return container.querySelector(":scope > [data-oe-translation-state]") || container;
    }

    updateTableOfContentNavbar(tableOfContentMain) {
        const tableOfContent = tableOfContentMain.closest(".s_table_of_content");
        const tableOfContentNavbarContent = this.getNavbarContainer(tableOfContent);
        const tableOfContentNavbarContentBefore = tableOfContentNavbarContent.innerHTML;
        super.updateTableOfContentNavbar(tableOfContentMain);
        const tableOfContentNavbarContentAfter = tableOfContentNavbarContent.innerHTML;
        if (tableOfContentNavbarContent.matches("[data-oe-translation-state]")) {
            tableOfContentNavbarContent.dataset.oeTranslationState = "none";
            if (tableOfContentNavbarContentBefore !== tableOfContentNavbarContentAfter) {
                tableOfContentNavbarContent.classList.add("o_dirty");
            }
        }
    }
}

registry
    .category("translation-plugins")
    .add(TranslateTableOfContentOptionPlugin.id, TranslateTableOfContentOptionPlugin);
