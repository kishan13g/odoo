import { Component, onWillStart } from "@odoo/owl";
import { CheckBox } from "@web/core/checkbox/checkbox";
import { registry } from "@web/core/registry";
import { useBus, useService } from "@web/core/utils/hooks";
import { ControlPanel } from "@web/search/control_panel/control_panel";
import { standardActionServiceProps } from "@web/webclient/actions/action_service";

import { ProductLine } from "./product_line/product_line";

export class AllocationReport extends Component {
    static template = "stock.AllocationReport";
    static components = {
        CheckBox,
        ControlPanel,
        ProductLine,
    }
    static props = { ...standardActionServiceProps };

    setup() {
        this.actionService = useService("action");
        this.ormService = useService("orm");
        this.context = this.props.action.context;

        useBus(this.env.bus, "print_labels", this.printLabel);

        onWillStart(async () => {
            this.data = await this.getReportData();
            this.doc = this.data.doc;
            this.hasContent = this.data.product_lines.length;
            this.config = this.data.config;
            this.showUom = this.config.show_uom;
        });
    }

    getProductLineProps(line) {
        return {
            line,
            showUom: this.showUom,
            openRecord: this.openRecord.bind(this),
        };
    }

    async getReportData() {
        const context = { ...this.context };
        const args = [
            { context, report_type: "html" },
        ];
        if (!context.active_model || !context.active_id) {
            // Try to find active model and id from the URL if they are missing from the context.
            const { breadcrumbs } = this.env.config;
            const url = breadcrumbs.length > 1 ? breadcrumbs[breadcrumbs.length - 2].url : "";
            const data = url.split("/");
            if (data.length > 2) {
                const id = data[data.length - 1];
                const resModel = this._getResModelFromPath(data[data.length - 2]);
                if (!isNaN(id) && resModel) {
                    context.active_id = Number(id);
                    context.active_model = "stock.picking";
                }
            }
        }
        return this.ormService.call(
            "stock.allocation.report",
            "get_report_data",
            args,
            { context },
        );
    }

    _getResModelFromPath(str) {
        if (["receipts", "internal"].includes(str)) {
            return "stock.picking";
        } else if (str === "manufacturing") {
            // TODO: move in `mrp` module.
            return "mrp.production";
        }
        return false;
    }

    openRecord(record) {
        return this.actionService.doAction({
            type: "ir.actions.act_window",
            res_model: record.res_model,
            res_id: record.id,
            views: [[false, "form"]],
            target: "current",
        });
    }

    goBack(record) {
        if (record && this.env.config.breadcrumbs.length === 1) {
            this.openRecord(record);
        } else {
            this.env.config.historyBack();
        }
    }

    async printLabel(ev) {
        if (!this.reportAction) {
            // Fetch report data only once and only if needed.
            this.reportAction = (await this.ormService.searchRead("ir.actions.report", [
                ["report_name", "=", "stock.report_reception_report_label"],
            ]))[0];
        }
        const { docids, movesQty } = ev.detail;
        const context = { active_ids: docids };
        const data = { docids, quantity: movesQty.join(",") };
        return this.actionService.doAction({ ...this.reportAction, context, data });
    }
}

registry.category("actions").add("allocation_report", AllocationReport);
