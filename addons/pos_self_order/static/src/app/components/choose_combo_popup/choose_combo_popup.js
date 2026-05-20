import { Dialog } from "@web/core/dialog/dialog";
import { Component } from "@odoo/owl";
import { useService } from "@web/core/utils/hooks";
import { useSelfOrder } from "@pos_self_order/app/services/self_order_service";

export class ChooseComboPopup extends Component {
    static template = "pos_self_order.ChooseComboPopup";
    static components = { Dialog };
    static props = {
        potentialCombos: Array,
        close: Function,
        getPayload: Function,
    };

    setup() {
        this.selfOrder = useSelfOrder();
        this.ui = useService("ui");
    }

    get allCombos() {
        return this.props.potentialCombos.map((combo) => ({
            ...combo,
            lines: this.selfOrder.comboSuggestion.getComboChoiceLines(combo.combinations),
        }));
    }

    confirm(combo) {
        this.props.getPayload(combo);
        this.props.close();
    }
}
