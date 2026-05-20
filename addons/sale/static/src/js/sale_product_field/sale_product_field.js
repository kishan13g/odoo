import {
    ProductLabelSectionAndNoteField,
    productLabelSectionAndNoteField,
} from "@account/components/product_label_section_and_note_field/product_label_section_and_note_field";
import { _t } from "@web/core/l10n/translation";
import { registry } from "@web/core/registry";
import { patch } from "@web/core/utils/patch";
import { useLayoutEffect, useState } from "@web/owl2/utils";
import { saleProductMixin } from "../sale_product_mixin";

export class SaleOrderLineProductField extends ProductLabelSectionAndNoteField {
    static template = "sale.SaleProductField";
    static props = {
        ...super.props,
        readonlyField: { type: Boolean, optional: true },
    };

    setup() {
        super.setup();
        this.isInternalUpdate = false;
        this.wasCombo = false;
        let isMounted = false;
        this.state = useState({
            ...this.state,
            showConfigurationButton: false,
        });
        useLayoutEffect(
            (value) => {
                if (!isMounted) {
                    isMounted = true;
                } else if (value && this.isInternalUpdate) {
                    // we don't want to trigger product update when update comes from an external sources,
                    // such as an onchange, or the product configuration dialog itself
                    if (this.wasCombo) {
                        // If the previously selected product was a combo, delete its selected combo
                        // items before changing the product.
                        this.props.record.update({ selected_combo_items: JSON.stringify([]) });
                    }
                    if (this.relation === "product.template" || this.isCombo) {
                        this._onProductTemplateUpdate();
                    } else {
                        this._onProductUpdate();
                    }
                }
                this.isInternalUpdate = false;
            },
            () => [this.value && this.value.id]
        );
    }

    get productName() {
        if (this.props.name == "product_template_id") {
            const product_id_data = this.props.record.data.product_id;
            if (product_id_data && product_id_data.display_name) {
                return product_id_data.display_name.split("\n")[0];
            }
        }
        return super.productName;
    }
    get isProductClickable() {
        // product form should be accessible if the widget field is readonly
        // or if the line cannot be edited (e.g. locked SO)
        return (
            this.props.readonlyField ||
            (this.props.record.model.root.activeFields.order_line &&
                this.props.record.model.root._isReadonly("order_line"))
        );
    }
    get hasConfigurationButton() {
        return this.isConfigurableTemplate || this.isCombo;
    }
    get isConfigurableTemplate() {
        return this.props.record.data.is_configurable_product;
    }
    // this method is available in saleProductMixin but we need it here to be able to handle the
    // combo product to non-combo product case
    get isCombo() {
        return (
            this.props.record.data.product_template_id
            && this.props.record.data.product_type === "combo"
        );
    }
    get isDownpayment() {
        return this.props.record.data.is_downpayment;
    }

    get configurationButtonHelp() {
        return _t("Edit Configuration");
    }

    /**
     * @override
     */
    get sectionAndNoteClasses() {
        return {
            ...super.sectionAndNoteClasses,
            "text-warning": (
                !this.isSectionOrSubSection
                && !this.isNote()
                && !this.productName
                && !this.isDownpayment
                && this.props.show_label_warning
            ),
        };
    }

    get label() {
        let label = this.props.record.data.name;
        if (this.translatedProductName && label.startsWith(this.translatedProductName)) {
            // Remove the translated name as it is already shown to the salesman on the SOL.
            label = label.slice(this.translatedProductName.length + 1);  // + "\n"
        } else {
            label = super.label;
        }
        return label;
    }

    get translatedProductName() {
        return this.props.record.data.translated_product_name;
    }

    parseLabel(value) {
        if (!this.translatedProductName) {
            return super.parseLabel(value);
        }
        return value && this.translatedProductName.concat("\n", value) || this.translatedProductName;
    }

    get m2oProps() {
        const p = super.m2oProps;
        const value = p.value && { ...p.value };
        if (this.isCombo && value && value.display_name) {
            // Show the product quantity next to the product name for combo lines.
            value.display_name = `${value.display_name} x ${this.props.record.data.product_uom_qty}`;
        }
        return {
            ...p,
            canOpen: this.props.canOpen && (!this.props.readonly || this.isProductClickable),
            update: (value) => {
                this.isInternalUpdate = true;
                this.wasCombo = this.isCombo;
                return p.update(value);
            },
            value,
        };
    }

    get relation() {
        return this.props.record.fields[this.props.name].relation;
    }

    get value() {
        return this.props.record.data[this.props.name];
    }

    onHoverProduct() {
        this.state.showConfigurationButton = true;
    }

    onLeaveProduct() {
        this.state.showConfigurationButton = false;
    }

    // Hooks for saleProductMixin
    _onProductTemplateUpdate() {}
    _onProductUpdate() {}
    onEditConfiguration() {}
}

// for enabling configuratiors and combos
patch(SaleOrderLineProductField.prototype, saleProductMixin());

export const saleOrderLineProductField = {
    ...productLabelSectionAndNoteField,
    component: SaleOrderLineProductField,
    extractProps(fieldInfo, dynamicInfo) {
        return {
            ...productLabelSectionAndNoteField.extractProps(fieldInfo, dynamicInfo),
            readonlyField: dynamicInfo.readonly,
        };
    },
    fieldDependencies: [
        { name: "is_configurable_product", type: "boolean" },
        { name: "product_type", type: "selection" },
        { name: "service_tracking", type: "selection" },
        { name: "product_template_attribute_value_ids", type: "many2many" },
        { name: "translated_product_name", type: "char" },
    ],
};

registry.category("fields").add("sol_product_many2one", saleOrderLineProductField);
