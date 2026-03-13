from collections import OrderedDict

from odoo import api, models


class StockAllocationReport(models.AbstractModel):
    _name = 'stock.allocation.report'
    _description = "Stock Allocation Report"

    @api.model
    def get_report_data(self, data):
        report_values = self._get_report_values(data)
        report_values['config'] = self._get_report_config()
        return report_values

    @api.model
    def _get_report_values(self, data):
        report_values = {
            'product_lines': [],
            'doc': False,
            'reason': self.env._("Operation not found"),
        }
        active_model = data['context'].get('active_model')
        if not active_model:
            return report_values
        doc = self._get_doc(active_model, data['context']['active_id'])
        product_lines = self._get_product_lines(doc)
        report_values['product_lines'] = list(product_lines.values())
        if doc:
            report_values['doc'] = {
                'id': doc.id,
                'res_model': doc._name,
                'name': doc.name,
                'source': self._get_record_source(doc),
            }
        return report_values

    def _get_record_source(self, record):
        return False

    @api.model
    def _get_report_config(self):
        return {
            'show_uom': self.env.user.has_group('uom.group_uom'),
        }

    @api.model
    def _get_doc(self, res_model, id):
        if res_model == 'stock.picking':
            return self.env['stock.picking'].search([
                ('id', 'in', [id]),
                ('picking_type_code', '!=', 'outgoing'),
                ('state', '!=', 'cancel'),
            ])
        return False

    def _get_product_lines(self, record):
        moves = self._get_moves(record)
        products = moves.product_id
        product_lines = {
            product.id: {
                'assigned_qty': 0,
                'code': product.code,
                'free_qty': 0,
                'id': product.id,
                'move_ids': [],
                'name': product.name,
                'display_name': product.display_name,
                'needs': [],
                'total_qty': 0,
                'uom': product.uom_id.read(['display_name'])[0],
            } for product in products
        }

        for move in moves:
            if move.state == 'cancel':
                continue
            product = move.product_id

            product_line = product_lines.get(product.id)
            product_line['move_ids'].append(move.id)
            quantity = move.quantity
            product_line['free_qty'] += quantity
            if move.move_dest_ids:
                # Move is already assigned.
                product_line['assigned_qty'] += quantity
                product_line['free_qty'] -= sum(move.product_uom_qty for move in move.move_dest_ids)
            product_line['total_qty'] += quantity

            for move_out in move.move_dest_ids:
                product_line['needs'].append(self._get_out_move_values(move_out))

        # Find needs.
        warehouse = record.picking_type_id.warehouse_id
        wh_location_ids = self.env['stock.location']._search([
            ('id', 'child_of', warehouse.view_location_id.id),
            ('usage', '!=', 'supplier'),
        ])

        allowed_states = ['confirmed', 'partially_available', 'waiting']
        if record.state == 'done':
            # Only done moves are allowed to be assigned to already reserved moves.
            allowed_states += ['assigned']

        domain = [
            ('state', 'in', allowed_states),
            ('product_qty', '>', 0),
            ('location_id', 'in', wh_location_ids),
            ('move_orig_ids', '=', False),
            ('product_id', 'in', products.ids),
            *self._get_extra_domain(record)
        ]
        out_moves = self.env['stock.move'].search(
            domain,
            order='reservation_date, priority desc, date, id',
            limit=80
        )

        for out_move in out_moves:
            source = (out_move._get_source_document(),)
            if not source:
                continue
            product_line = product_lines.get(out_move.product_id.id)
            out_values = self._get_out_move_values(out_move)
            product_line['needs'].append(out_values)

        return product_lines

    def _get_moves(self, record):
        if record._name == 'stock.picking':
            return record.move_ids.filtered(
                lambda m: m.product_id.is_storable and m.state != 'cancel'
            )
        return self.env['stock.move']

    def _get_extra_domain(self, record):
        return [('picking_id', 'not in', record.ids)] if record._name == 'stock.picking' else []

    def _get_out_move_values(self, out_move):
        picking = out_move.picking_id
        source = out_move._get_source_document()
        partner_info, picking_info, source_info = False, False, False
        if source != picking:
            source_info = {
                'id': source.id,
                'res_model': source._name,
                'display_name': source.display_name,
            }
        if picking:
            picking_info = {
                'id': picking.id,
                'res_model': 'stock.picking',
                'display_name': picking.display_name,
            }
            partner_info = {
                'id': picking.partner_id.id,
                'res_model': 'res.partner',
                'display_name': picking.partner_id.display_name,
            }
        return {
            **out_move.read(['date', 'priority', 'state'])[0],
            'favorite': out_move.priority == '1',
            'id': out_move.id,
            'date': out_move.date,
            'is_reserved': bool(out_move.move_orig_ids),
            'move_orig_ids': out_move.move_orig_ids.ids,
            'partner': partner_info,
            'picking': picking_info,
            'reserved_quantity': out_move.quantity,
            'quantity': out_move.product_uom_qty,
            'source': source_info,
            'state': out_move.state,
            'uom': out_move.uom_id.read(['display_name'])[0],
        }

    # ACTIONS
    def action_assign(self, src_move_ids, out_move_ids, quantity):
        """TODO"""
        src_moves = self.env['stock.move'].browse(src_move_ids)
        out_moves = self.env['stock.move'].browse(out_move_ids)
        new_move_vals = []
        out_to_new_out = OrderedDict()

        qty_by_move_id = {}
        for out_move in out_moves:
            if quantity <= 0:
                break  # No more available quantity.
            qty_to_assign = min(quantity, out_move.product_qty)
            qty_by_move_id[out_move.id] = qty_to_assign
            quantity -= qty_to_assign
            # Split the out move if not enough quantity to fullfil its demand.
            if out_move.product_id.uom_id.compare(out_move.product_qty, qty_to_assign) == 1:
                new_move = out_move._split(out_move.product_qty - qty_to_assign)
                if new_move:
                    new_move[0]['reservation_date'] = out_move.reservation_date
                new_move_vals += new_move
                out_to_new_out[out_move.id] = self.env['stock.move']
        new_outs = self.env['stock.move'].create(new_move_vals)
        # Don't do action confirm to avoid creating additional unintentional reservations.
        new_outs.write({'state': 'confirmed'})
        for i, k in enumerate(out_to_new_out.keys()):
            out_to_new_out[k] = new_outs[i]

        outs_to_process = out_moves
        for src_move in src_moves:
            move_quantity = src_move.product_qty or src_move.uom_id._compute_quantity(
                src_move.quantity,
                src_move.product_id.uom_id,
                rounding_method='HALF-UP'
            )
            already_assigned_qty = sum(src_move.move_dest_ids.mapped('product_qty'))
            available_quantity = move_quantity - already_assigned_qty
            if src_move.product_id.uom_id.compare(0, available_quantity) >= 0:
                # In move is already completely linked => don't count it again.
                continue

            outs_processed = self.env['stock.move']
            for out_move in outs_to_process:
                outs_processed += out_move
                linked_qty = min(available_quantity, out_move.product_qty)
                self._allocate_moves(src_move, out_move)
                out_move.procure_method = 'make_to_order'
                available_quantity -= linked_qty
                if src_move.product_id.uom_id.compare(0, available_quantity) >= 0:
                    # No more qty to assign from this source: stop looping on out moves.
                    break
            outs_to_process -= outs_processed
        return [self._get_out_move_values(out_move) for out_move in out_moves | new_outs]

    def action_unassign(self, src_move_ids, out_move_ids, quantity):
        """TODO"""
        src_moves = self.env['stock.move'].browse(src_move_ids)
        out_moves = self.env['stock.move'].browse(out_move_ids)
        out_moves_to_merge = self.env['stock.move']
        out_moves_to_return = self.env['stock.move']
        outs_to_process = out_moves
        freed_quantity_by_move_ids = {move.id: 0 for move in src_moves}
        for src_move in src_moves:
            for out_move in outs_to_process:
                if src_move not in out_move.move_orig_ids:
                    continue
                # freed_qty = out_move.product_uom_qty - out_move.quantity
                freed_qty = out_move.product_uom_qty
                freed_quantity_by_move_ids[src_move.id] += freed_qty
                self._unallocate_moves(src_move, out_move)
                out_moves_to_merge |= out_move

        # Handle annoying use cases where we need to split the out move:
        # 1. batch reserved + individual picking unreserved
        # 2. moves linked from backorder generation
        for out_move in out_moves:
            qty_still_linked = sum(out_move.move_orig_ids.mapped('product_qty'))
            split_vals = out_move._split(qty_still_linked)
            new_move_vals = len(split_vals) >= 1 and split_vals[0]
            if new_move_vals:
                new_move_vals['procure_method'] = 'make_to_order'
                new_move_vals['reservation_date'] = out_move.reservation_date
                new_out = self.env['stock.move'].create(new_move_vals)
                # Don't do action confirm to avoid creating additional unintentional reservations.
                new_out.write({'state': 'confirmed'})
                out_moves_to_return |= new_out
                out_move.move_line_ids.move_id = new_out
                (out_move | new_out)._compute_quantity()
                if new_out.quantity > new_out.product_qty:
                    # Extra reserved amount goes to no longer linked out.
                    reserved_amount_to_remain = new_out.quantity - new_out.product_qty
                    for move_line_id in new_out.move_line_ids:
                        if reserved_amount_to_remain <= 0:
                            break
                        if move_line_id.quantity_product_uom > reserved_amount_to_remain:
                            new_move_line = move_line_id.copy({'quantity': 0})
                            new_move_line.quantity = out_move.product_id.uom_id._compute_quantity(move_line_id.quantity_product_uom - reserved_amount_to_remain, move_line_id.uom_id, rounding_method='HALF-UP')
                            move_line_id.quantity -= new_move_line.quantity
                            move_line_id.move_id = out_move
                            break
                        else:
                            move_line_id.move_id = out_move
                            reserved_amount_to_remain -= move_line_id.quantity_product_uom
                    (out_move | new_out)._compute_quantity()
                out_move.move_orig_ids = False
                new_out._recompute_state()

        # Check if out moves can be merged (they can have be split by previous allocation.)
        for move in out_moves_to_merge:
            out_moves_to_return |= move._merge_moves()

        return {
            'freed_quantity_by_move_ids': freed_quantity_by_move_ids,
            # TODO: to check, normally we have to return `out_moves_to_return` values, calling `exists` shouldn't be needed.
            'out_moves': [self._get_out_move_values(out_move) for out_move in out_moves if out_move.exists()],
        }

    def _allocate_moves(self, in_move, out_move):
        """ Assign out move as the in move's destination, and share reference
        across source documents."""
        allocated_location = in_move.picking_type_id.allocated_location_id
        in_move.move_dest_ids |= out_move
        if out_ref := out_move.reference_ids:
            in_move._get_source_document()._add_reference(out_ref)
        if in_ref := in_move.reference_ids:
            out_move._get_source_document()._add_reference(in_ref)

        # If in move is not done yet and an allocated location is defined, update its destination
        # to use the allocated location. Out move's source location will be updated only when the
        # operation is done (see `_apply_allocation`).
        if allocated_location and in_move.state != 'done':
            in_move.location_dest_id = allocated_location
            in_move.move_line_ids.location_dest_id = allocated_location

    def _unallocate_moves(self, in_move, out_move):
        """ Unassign out move as the in move's destination, and remove shared
        reference across source documents if any."""
        allocated_location = in_move.picking_type_id.allocated_location_id
        if out_ref := out_move.reference_ids:
            in_move._get_source_document()._remove_reference(out_ref)
        if in_ref := in_move.reference_ids:
            out_move._get_source_document()._remove_reference(in_ref)
        out_move._break_mto_link(in_move)
        if allocated_location and in_move.state != 'done':
            """ TODO: reset dest. location to default one """
