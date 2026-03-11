import { FormController } from "@web/views/form/form_controller";
import { useDeleteCalendarEvent } from "@calendar/views/hooks";
import { useService } from "@web/core/utils/hooks";

export class CalendarFormController extends FormController {
    setup() {
        super.setup();
        this.actionService = useService("action");
        this.deleteCalendarEvent = useDeleteCalendarEvent({ model: this.model });
    }

    /**
     * @override
     */
    async beforeExecuteActionButton(clickParams) {
        const action = clickParams.name;
        if (action === "clear_videocall_location") {
            this.model.root.clearLocation();
            return false;
        } else if (action === "set_discuss_videocall_location") {
            this.model.root.setLocation();
            return false;
        }
        return super.beforeExecuteActionButton(...arguments);
    }

    /**
     * @override
     */
    async deleteRecord() {
        const record = this.model.root;
        await this.deleteCalendarEvent({
            resId: record.resId,
            currentAttendeeId: record.data.current_attendee.id,
            currentStatus: record.data.current_status,
            isDraft: record.data.is_draft,
            organizerId: record.data.user_id.id,
            partnerIds: record.data.partner_ids.resIds,
            recurrency: record.data.recurrency,
            start: record.data.start,
            deleteConfirmationDialogProps: this.deleteConfirmationDialogProps,
            nextAction: { type: "ir.actions.act_url", target: "self", url: "/odoo/calendar" },
        });
    }

    shouldAskInvitationsSending(record) {
        return record.newPartners.length > 0 && record.data.start >= luxon.DateTime.now() && !record.data.is_draft;
    }

    async onRecordSaved(record, changes) {
        await super.onRecordSaved(...arguments);
        record.newPartners = (changes.partner_ids ?? []).reduce((acc, partner) => {
            if (partner[0] === 4) {
                acc.push(partner[1]);
            }
            return acc;
        }, []);
        if (this.shouldAskInvitationsSending(record)) {
            const actionOpenInviteWizard = await this.orm.call("calendar.event", "action_open_invite_wizard", [record.resId, record.newPartners]);
            if (actionOpenInviteWizard && actionOpenInviteWizard.context) {
                this.actionService.doAction(actionOpenInviteWizard);
            }
        }
    }
}
