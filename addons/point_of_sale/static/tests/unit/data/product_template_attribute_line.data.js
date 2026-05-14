import { models } from "@web/../tests/web_test_helpers";

export class ProductTemplateAttributeLine extends models.ServerModel {
    _name = "product.template.attribute.line";

    _load_pos_data_fields() {
        return ["display_name", "attribute_id", "product_template_value_ids"];
    }

    _records = [
        {
            id: 101,
            display_name: "Addon",
            attribute_id: 9,
            product_template_value_ids: [1001],
        },
        {
            id: 102,
            display_name: "Engraving",
            attribute_id: 10,
            product_template_value_ids: [1002],
        },
    ];
}
