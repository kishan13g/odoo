import { Component, onWillUpdateProps } from "@odoo/owl";
import { CheckBox } from "@web/core/checkbox/checkbox";
import { parseDate, serializeDate, serializeDateTime } from "@web/core/l10n/dates";
const { DateTime } = luxon;

export class OutLine extends Component {
    static template = "stock.AllocationReport.OutLine";
    static props = {
        allocateQuantity: Number,
        availableQuantity: Number,
        inLine: Object,
        moves: Array,
        openRecord: Function,
        showUom: Boolean,
        updateMoveReservation: Function,
    };
    static components = {
        CheckBox,
    }

    setup() {
        this._defineMovesProperties()
        onWillUpdateProps(this._defineMovesProperties.bind(this));
    }

    _defineMovesProperties() {
        const { moves } = this.props;
        this.favorite = moves.some(move => move.priority == 1);
        this.isReserved = moves.some(move => move.is_reserved || move.move_orig_ids.length);
        this.date = moves[0].date;
        this.isLate = this.date < serializeDateTime(DateTime.now());
        this.partner = moves[0].partner;
        this.picking = moves[0].picking;
        this.source = moves[0].source;
        this.uom = moves[0].uom;
        this.demandQuantity = 0;
        this.reservedQuantity = 0;
        for (const move of moves) {
            this.demandQuantity += move.quantity;
            if (move.is_reserved) {
                this.reservedQuantity += move.quantity;
            }
        }
    }

    get quantityCSSClass() {
        if (this.reservedQuantity) {
            return this.reservedQuantity >= this.demandQuantity ? "text-success" : "text-warning";
        } else if (this.props.allocateQuantity && this.props.allocateQuantity >= this.demandQuantity) {
            return "";
        }
        return "text-danger";
    }

    get quantityToDisplay() {
        return this.reservedQuantity || this.props.allocateQuantity;
    }

    getCheckBoxProps() {
        let disabled = this.isReserved ? false : !this.props.availableQuantity;
        if (this.props.moves.some(move => ["cancel", "done"].includes(move.state))) {
            disabled = true;
        }
        return {
            disabled,
            id: String(this.props.id),
            value: this.isReserved,
            name: "Reserved",
            className: "o_field_boolean o_boolean_toggle form-switch m-auto",
            onChange: (value) => {
                return this.props.updateMoveReservation(value, this.props);
            },
        }
    }

    displayDate(date) {
        return serializeDate(parseDate(date));
    }

    async printLabels() {
        const docids = this.props.moves.map((move) => move.id)
        const movesQty = this.props.moves.map((move) => move.is_reserved ? move.quantity : 0);
        await this.env.bus.trigger("print_labels", { docids, movesQty });
    }
}
