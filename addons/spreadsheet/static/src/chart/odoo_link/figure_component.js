import { patch } from "@web/core/utils/patch";
import * as spreadsheet from "@odoo/o-spreadsheet";
import { useService } from "@web/core/utils/hooks";
import { _t } from "@web/core/l10n/translation";
import { navigateToOdoolinkFromChart } from "../odoo_chart/odoo_chart_helpers";
import { SEE_RECORD_LIST, SEE_RECORD_LIST_VISIBLE } from "../../list/list_actions";

const { toCartesian } = spreadsheet.helpers;

patch(spreadsheet.components.FigureComponent.prototype, {
    setup() {
        super.setup();
        this.actionService = useService("action");
        this.notificationService = useService("notification");
    },
    get chartId() {
        if (this.props.figureUI.tag !== "chart" && this.props.figureUI.tag !== "carousel") {
            return undefined;
        }
        return this.env.model.getters.getChartIdFromFigureId(this.props.figureUI.id);
    },
    async navigateToOdooLink(newWindow) {
        await navigateToOdoolinkFromChart(this.env, this.chartId, newWindow);
    },
    get hasOdooLink() {
        return this.env.model.getters.getChartOdooLink(this.chartId) !== undefined;
    },
});

patch(spreadsheet.components.ScorecardChart.prototype, {
    setup() {
        super.setup();
        this.actionService = useService("action");
        this.notificationService = useService("notification");
    },
    async navigateToOdooLink(newWindow) {
        await navigateToOdoolinkFromChart(this.env, this.props.chartId, newWindow);
    },
    get hasOdooLink() {
        return this.env.model.getters.getChartOdooLink(this.props.chartId) !== undefined;
    },
    cellPosition(env, xc) {
        if (xc.includes("!")) {
            const [sheetName, XC] = xc.split("!");
            const sheetId = env.model.getters.getSheetIdByName(sheetName);
            if (!sheetId) {
                return undefined;
            }
            const position = toCartesian(XC);
            return { ...position, sheetId };
        } else {
            const sheetId = env.model.getters.getActiveSheetId();
            const position = toCartesian(xc);
            return { ...position, sheetId };
        }
    },
    getEvSection(ev) {
        const canvasRect = this.canvas.el.getBoundingClientRect();
        const zoom = this.env.model.getters.getViewportZoomLevel();
        const config = this.config(canvasRect, zoom);

        const y = (ev.clientY - canvasRect.top) / zoom;
        const PADDING = 5;

        if (config.title && y < config.title.position.y + PADDING) {
            return "TITLE";
        } else if (config.key && y < config.key.position.y + PADDING) {
            return "KEY";
        } else if (config.baseline) {
            return "BASELINE";
        } else {
            return "NONE";
        }
    },
    async onClick(ev, isMiddleClick) {
        if (!this.env.isDashboard()) {
            return;
        }
        const section = this.getEvSection(ev);
        if (section === "KEY" || section === "BASELINE") {
            const def = this.env.model.getters.getChartDefinition(this.props.chartId);
            const positionString = section === "KEY" ? def.keyValue : def.baseline;
            const position = this.cellPosition(this.env, positionString);
            if (position && SEE_RECORD_LIST_VISIBLE(position, this.env.model.getters)) {
                SEE_RECORD_LIST(position, this.env, isMiddleClick);
                return;
            }
        }
        if (this.hasOdooLink) {
            await this.navigateToOdooLink(isMiddleClick);
        }
    },
    onMouseMove(ev) {
        if (!this.env.isDashboard()) {
            return;
        }
        const section = this.getEvSection(ev);
        if (this.currentSection === section) {
            return;
        }
        let tooltip = "";
        this.currentSection = section;
        if (section === "KEY" || section === "BASELINE") {
            const def = this.env.model.getters.getChartDefinition(this.props.chartId);
            const positionString = section === "KEY" ? def.keyValue : def.baseline;
            const position = this.cellPosition(this.env, positionString);
            if (position && SEE_RECORD_LIST_VISIBLE(position, this.env.model.getters)) {
                tooltip = section === "KEY" ? _t("Go to Key record") : _t("Go to baseline record");
            }
        }
        if (!tooltip && this.hasOdooLink) {
            tooltip = _t("Go to link");
        }
        this.canvas.el.title = tooltip;
    },
});

patch(spreadsheet.components.GaugeChartComponent.prototype, {
    setup() {
        super.setup();
        this.actionService = useService("action");
        this.notificationService = useService("notification");
    },
    async navigateToOdooLink(newWindow) {
        await navigateToOdoolinkFromChart(this.env, this.props.chartId, newWindow);
    },
    get hasOdooLink() {
        return this.env.model.getters.getChartOdooLink(this.props.chartId) !== undefined;
    },
    async onClick() {
        if (this.env.isDashboard() && this.hasOdooLink) {
            await this.navigateToOdooLink();
        }
    },
});
