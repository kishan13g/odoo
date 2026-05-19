import { registry } from "@web/core/registry";
import { stepUtils } from "@web_tour/tour_utils";

registry.category("web_tour.tours").add("calendar_invitations_tour", {
    steps: () => [
        {
            trigger: 'div[name="name"] input',
            run: "edit Upcoming Event",
        },
        {
            trigger: ".o_field_widget[name='partner_ids'] input",
            run: "edit Test Partner",
        },
        ...stepUtils.saveForm(),
        {
            trigger: ".modal-content:contains('Send invitations to the new attendees?') button:contains('send')",
            run: "click",
        },
        stepUtils.goToUrl("odoo/calendar/calendar.event/new"),
        {
            trigger: 'div[name="name"] input',
            run: "fill Past Event",
        },
        ...stepUtils.saveForm(),
        {
            trigger: "body:not(.modal-content)",
        }
    ],
});