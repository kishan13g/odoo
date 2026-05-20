import { Component } from "@odoo/owl";
import { useState } from "@web/owl2/utils";
import { useService } from "@web/core/utils/hooks";

import { OutLine } from "../out_line/out_line";

export class ProductLine extends Component {
    static template = "stock.AllocationReport.ProductLine";
    static props = {
        line: Object,
        showUom: Boolean,
        openRecord: Function,
    };
    static components = {
        OutLine,
    }

    setup() {
        this.ormService = useService("orm");
        this.actionService = useService("action");
        this.name = this.props.line.display_name;
        this.uom = this.props.line.uom;
        this.totalQty = this.props.line.total_qty;
        const needs = this.defineNeeds(this.props.line.needs);
        this.needs = needs.sort((needA, needB) => {
            const reservationA = needA.moves.some(move => move.is_reserved);
            const reservationB = needB.moves.some(move => move.is_reserved);
            return reservationB - reservationA;
        });

        this.state = useState({ freeQty: this.props.line.free_qty });
        this.shareQuantity();
    }

    _getOperationKey(outMove) {
        let key = outMove.picking ? `stock.picking_${outMove.picking.id}` : "0";
        if (outMove.source) {
            key += `,${outMove.source.res_model}_${outMove.source.id}`;
        }
        return key;
    }

    defineNeeds(outMoves) {
        this.needsByOperations = this.needsByOperations || {};
        for (const outMove of outMoves) {
            let key = this._getOperationKey(outMove);
            if (!this.needsByOperations[key]) {
                this.needsByOperations[key] = {
                    allocateQuantity: 0,
                    moves: [],
                };
            } else {
                const moveIndex = this.needsByOperations[key].moves.findIndex(
                    move => move.id === outMove.id
                );
                if (moveIndex !== -1) {
                    this.needsByOperations[key].moves[moveIndex] = outMove;
                    continue;
                }
            }

            const currentNeed = this.needsByOperations[key]
            currentNeed.moves.push(outMove);
        }
        return Object.values(this.needsByOperations);
    }

    /**
     * Share available quantity between all needs.
     */
    shareQuantity() {
        let quantityToAllocate = this.state.freeQty;
        for (const outLine of this.needs) {
            outLine.allocateQuantity = 0;
            if (quantityToAllocate <= 0) {
                continue;
            }
            for (const outMove of outLine.moves) {
                if (!outMove.is_reserved && quantityToAllocate > 0) {
                    const qtyForThisNeed = Math.min(quantityToAllocate, outMove.quantity);
                    outLine.allocateQuantity += qtyForThisNeed;
                    quantityToAllocate -= qtyForThisNeed;
                }
            }
        }
    }

    async updateMoveReservation(toReserve, outLine) {
        const inIds = this.props.line.move_ids;
        const outIds = outLine.moves.map(move => move.id);
        if (toReserve) {
            // Do the allocation.
            const notAssignedMoves = outLine.moves
                .filter(move => !move.is_reserved && !move.move_orig_ids.length);
            const outDemandQty = notAssignedMoves.reduce((qty, move) => qty += move.quantity, 0);
            const quantityToReserve = Math.min(this.state.freeQty, outDemandQty);
            const outMovesData = await this.ormService.call(
                "stock.allocation.report",
                "action_assign",
                [false, inIds, outIds, quantityToReserve],
            );
            this.synchroniseUpdatedMoves(outMovesData);
            this.state.freeQty -= quantityToReserve;
        } else {
            // Free allocated quantity.
            const quantityToFree = outLine.allocateQuantity || outLine.moves.reduce(
                (qtySum, move) => qtySum + (move.is_reserved ? move.quantity : 0), 0
            );
            const res = await this.ormService.call(
                "stock.allocation.report",
                "action_unassign",
                [false, inIds, outIds, quantityToFree],
            );
            this.synchroniseUpdatedMoves(res.out_moves);
            // Take account of freed quantity.
            const freedQtyByMoveId = res.freed_quantity_by_move_ids;
            const freedQty = Object.values(freedQtyByMoveId).reduce((t, v) => t + v, 0);
            this.state.freeQty += freedQty;
        }
        this.shareQuantity();
    }

    /**
     * In order to display correct information after an allocation/desallocation,
     * this method updates stock moves' values with last fetched version.
     * @param {Array<Object>} updatedOutMoves
     */
    synchroniseUpdatedMoves(updatedOutMoves) {
        const key = this._getOperationKey(updatedOutMoves[0]);
        const needMoves = this.needsByOperations[key].moves;
        // Iterate on known moves in order to update them.
        for (let i = (needMoves.length - 1); i >= 0; i--) {
            const needMove = needMoves[i];
            let updated = false;
            for (let j = (updatedOutMoves.length - 1); j >= 0; j--) {
                const move = updatedOutMoves[j];
                if (needMove.id === move.id) {
                    // Update hte component's move values and remove if from `updatedOutMoves`.
                    Object.assign(needMove, move);
                    updatedOutMoves.splice(j, 1);
                    updated = true;
                }
            }
            if (!updated) {
                // The move wasn't found, which means it was probably merged so we remove it.
                needMoves.splice(i, 1);
            }
        }
        // All remaining `updatedOutMoves` are added (new moves, probably
        // created by split an existing move).
        if (updatedOutMoves.length) {
            needMoves.push(...updatedOutMoves);
        }
    }

    getOutLineProps(outLine) {
        return {
            ...outLine,
            availableQuantity: this.state.freeQty,
            inLine: this.props.line,
            openRecord: this.props.openRecord,
            showUom: this.props.showUom,
            updateMoveReservation: this.updateMoveReservation.bind(this),
        };
    }

    async onClickForecast() {
        const action = await this.ormService.call(
            "stock.move",
            "action_product_forecast_report",
            [[this.props.line.move_ids[0]]],
        );

        return this.actionService.doAction(action);
    }
}
