# -*- coding: utf-8 -*-
# Part of Odoo. See LICENSE file for full copyright and licensing details.

from odoo import models


class IrUiMenu(models.Model):
    _inherit = 'ir.ui.menu'

    def _load_menus_blacklist(self):
        res = super()._load_menus_blacklist()
        if not self.env.user.has_group('project.group_project_manager') and (menu := self.env.ref('project.rating_rating_menu_project', raise_if_not_found=False)):
            res.append(menu.id)
        if self.env.user.has_group('project.group_project_stages'):
<<<<<<< e9781f5c304e347c276a5348b7443f6fe28ab5e4
            res.append(self.env.ref('project.menu_projects').id)
            res.append(self.env.ref('project.menu_projects_config').id)
        if not (
            self.env.user.has_group('project.group_project_stages') and
            self.env.user.has_group('base.group_no_one')
        ):
            res.append(self.env.ref('project.menu_project_config_project_stage').id)
||||||| bf3c0c04e9e47988d289f6c7dc6cb03313187ad0
            res.append(self.env.ref('project.menu_projects').id)
            res.append(self.env.ref('project.menu_projects_config').id)
=======
            for xmlid in [
                'project.menu_projects',
                'project.menu_projects_config',
            ]:
                if menu := self.env.ref(xmlid, raise_if_not_found=False):
                    res.append(menu.id)
>>>>>>> cbad8bec1904253b99bb0f51beef0827f3f47734
        return res
