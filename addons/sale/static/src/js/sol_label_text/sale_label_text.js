import {
    AccountLabelTextField,
    listAccountLabelSectionAndNoteText,
} from "@account/components/account_label_text/account_label_text";
import {
    listSectionAndNoteText,
    ListSectionAndNoteText,
    sectionAndNoteText,
    SectionAndNoteText,
} from "@account/components/section_and_note_fields_backend/section_and_note_fields_backend";
import { _t } from "@web/core/l10n/translation";
import { registry } from "@web/core/registry";
import { omit } from "@web/core/utils/objects";
import { patch } from "@web/core/utils/patch";
import { CharField } from "@web/views/fields/char/char_field";
import { saleProductMixin } from "../sale_product_mixin";

export class SaleLabelTextField extends AccountLabelTextField {
    static template = "sale.SaleLabelTextField";

    setup() {
        super.setup();
        this.productCols.push("product_template_id");
    }

    get hasVariantColumn() {
        return this.env.getActiveColumns().some((col) => col.name === "product_id");
    }

    get m2XAutoCompleteModel() {
        return this.hasVariantColumn ? "product.product" : "product.template";
    }

    // this method is available in saleProductMixin but we need it here to be able to handle the
    // combo product to non-combo product case
    get isCombo() {
        return (
            this.props.record.data.product_template_id &&
            this.props.record.data.product_type === "combo"
        );
    }

    get productDomain() {
        return [["sale_ok", "=", true]];
    }

    get hasConfigurationButton() {
        return this.isConfigurableTemplate || this.isCombo;
    }

    get isConfigurableTemplate() {
        return this.props.record.data.is_configurable_product;
    }

    get configurationButtonHelp() {
        return _t("Edit Configuration");
    }

    get canEditProduct() {
        return (
            super.canEditProduct &&
            !this.props.record.data.mandatory_product &&
            !this.props.record.data.combo_item_id &&
            (this.props.record.data.state != "sale" || this.props.record.isNew)
        );
    }

    async updateMany2XProduct(record) {
        const wasCombo = this.isCombo;
        const fieldName = this.hasVariantColumn ? "product_id" : "product_template_id";
        await this.props.record.update({ [fieldName]: { id: record.id } });
        if (!this.props.record.data.product_template_id) {
            return;
        }
        // The label autocomplete is not bound to the product field itself, so run the
        // product configuration flow after the template update has been applied.
        if (wasCombo) {
            await this.props.record.update({ selected_combo_items: JSON.stringify([]) });
        }
        if (fieldName === "product_id") {
            this._onProductUpdate();
        } else {
            this._onProductTemplateUpdate();
        }
    }

    // Hooks for saleProductMixin
    _onProductTemplateUpdate() {}
    _onProductUpdate() {}
    onEditConfiguration() {}
}

// for enabling configuratiors and combos
patch(SaleLabelTextField.prototype, saleProductMixin());

export class SaleOrderLineText extends SectionAndNoteText {
    get componentToUse() {
        return this.props.record.data.product_type === "combo" ? CharField : super.componentToUse;
    }
}

export class ListSaleLabelSectionAndNoteText extends ListSectionAndNoteText {
    static template = "sale.ListSaleLabelSectionAndNoteText";
    static props = {
        ...ListSectionAndNoteText.props,
        context: { type: Object, optional: true },
    };

    get componentToUse() {
        const record = this.props.record;
        if (!record.data.display_type && "product_id" in record.activeFields) {
            return SaleLabelTextField;
        } else if (record.data.product_type === "combo") {
            return CharField;
        }
        return super.componentToUse;
    }

    get componentProps() {
        if (this.componentToUse === SaleLabelTextField) {
            return this.props;
        }
        return omit(this.props, "context");
    }
}

export const saleOrderLineLabelText = {
    ...sectionAndNoteText,
    component: SaleOrderLineText,
};

export const listSaleOrderLineLabelText = {
    ...listSectionAndNoteText,
    ...listAccountLabelSectionAndNoteText,
    component: ListSaleLabelSectionAndNoteText,
    fieldDependencies: [
        { name: "is_configurable_product", type: "boolean" },
        { name: "product_type", type: "selection" },
        { name: "service_tracking", type: "selection" },
        { name: "product_template_attribute_value_ids", type: "many2many" },
        { name: "mandatory_product", type: "boolean" },
    ],
};

registry.category("fields").add("sol_label_text", saleOrderLineLabelText);
registry.category("fields").add("list.sol_label_text", listSaleOrderLineLabelText);
