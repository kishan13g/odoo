import { patch } from "@web/core/utils/patch";
import { AvatarCardPopover } from "@mail/discuss/web/avatar_card/avatar_card_popover";
import { ConfirmationDialog } from "@web/core/confirmation_dialog/confirmation_dialog";
import { _t } from "@web/core/l10n/translation";
import { user } from "@web/core/user";
import { useService } from "@web/core/utils/hooks";

export const patchAvatarCardPopover = {
    setup() {
        super.setup();
        this.orm = useService("orm");
        this.dialogService = useService("dialog");
        this.userInfoTemplate = "hr.avatarCardUserInfos";
    },
    get email() {
        return this.employeeId?.work_email || super.email;
    },
    get phone() {
        return this.employeeId?.work_phone || super.phone;
    },
    get employeeId() {
        return this.partner?.employee_id;
    },
    async getProfileAction() {
        if (!this.employeeId) {
            return super.getProfileAction(...arguments);
        }
        const employeeCompany = this.employeeId.company_id;
        const activeCompanyIds = user.activeCompanies.map((c) => c.id);
        if (!activeCompanyIds.includes(employeeCompany.id)) {
            const allowedCompanyIds = user.allowedCompanies.map((c) => c.id);
            if (!allowedCompanyIds.includes(employeeCompany.id)) {
                return super.getProfileAction(...arguments);
            }
            const confirmed = await new Promise((resolve) => {
                this.dialogService.add(ConfirmationDialog, {
                    title: _t("Switch company"),
                    body: _t(
                        "%(name)s belongs to another company. Activate it to view the profile?",
                        { name: this.partner.name }
                    ),
                    confirmLabel: _t("Activate and view"),
                    confirm: () => resolve(true),
                    cancel: () => resolve(false),
                    dismiss: () => resolve(false),
                });
            });
            if (!confirmed) {
                return false;
            }
            user.activateCompanies([...activeCompanyIds, employeeCompany.id], {
                reload: false,
            });
        }
        return this.orm.call("hr.employee", "get_formview_action", [this.employeeId.id]);
    },
};

export const unpatchAvatarCardPopover = patch(AvatarCardPopover.prototype, patchAvatarCardPopover);
