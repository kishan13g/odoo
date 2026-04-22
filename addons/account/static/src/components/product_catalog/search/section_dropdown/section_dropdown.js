import { Component } from "@odoo/owl";
import { Dropdown } from "@web/core/dropdown/dropdown";
import { DropdownItem } from "@web/core/dropdown/dropdown_item";
import { rpc } from "@web/core/network/rpc";

export class SectionDropdown extends Component {
    static template = "account.SectionDropdown";
    static components = { Dropdown, DropdownItem };

    static props = {
        section: Object,
        state: Object,
        selectedSection: Object,
    };

    get parent() {
        return this.env.findSectionById(this.props.section.parent_id);
    }

    async deleteSection() {
        const { section, state } = this.props;

        await rpc(
            "/product/catalog/delete_section",
            this.env.getSectionInfoParams({ section_id: section.id })
        );

        if (section.parent_id) {
            this.parent.children = this.parent.children.filter(c => c.id !== section.id);
        } else {
            state.sections = state.sections.filter(s => s.id !== section.id);
        }

        this.env.searchModel.trigger('section-subtotal-change', {
            sectionId: section.parent_id || section.id,
            subtotalDelta: -section.subtotal,
        });

        const selectedSectionId = this.env.searchModel.selectedSection.sectionId;
        if (selectedSectionId === section.id) {
            this.env.setSelectedSection(state.sections[0]?.id || false, false);
        }
    }

    async duplicateSection() {
        const duplicateSectionId = await rpc("/product/catalog/duplicate_section",
            this.env.getSectionInfoParams({
                section_id: this.props.section.id,
                parent_id: this.props.section.parent_id,
            })
        );
        await this.env.loadSections(duplicateSectionId);
    }
}
