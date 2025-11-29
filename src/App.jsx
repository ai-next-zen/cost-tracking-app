import React, { useState } from 'react';
import './App.css';

function App() {
  const todayStr = new Date().toISOString().slice(0, 10);

  const [activeTab, setActiveTab] = useState('labor');

  const [laborers, setLaborers] = useState([]);
  const [laborerForm, setLaborerForm] = useState({ name: '', contact: '' });
  const [editingLaborerId, setEditingLaborerId] = useState(null);
  const [editLaborerForm, setEditLaborerForm] = useState({ contact: '' });

  const [assignmentForm, setAssignmentForm] = useState({ laborerId: '', salaryType: 'monthly', salaryAmount: '', startDate: todayStr, endDate: '' });
  const [editingAssignmentId, setEditingAssignmentId] = useState(null);
  const [editAssignmentForm, setEditAssignmentForm] = useState({ endDate: '', active: false });
  const [transactions, setTransactions] = useState([]);
  const [transactionForm, setTransactionForm] = useState({ assignmentId: '', type: 'debit', amount: '', date: new Date().toISOString(), note: '' });
  const [editingTransactionId, setEditingTransactionId] = useState(null);
  const [editTransactionForm, setEditTransactionForm] = useState({ laborerId: '', type: 'debit', amount: '', note: '' });

  // Helper to interpret stored date strings (YYYY-MM-DD) as local dates
  const toLocalDate = (dateStr) => {
    if (!dateStr) return null;
    // If stored as YYYY-MM-DD, treat it as local midnight to avoid timezone shift
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return new Date(dateStr + 'T00:00');
    return new Date(dateStr);
  };

  const displayDate = (dateStr) => {
    const d = toLocalDate(dateStr);
    return d ? d.toLocaleDateString() : '';
  };

  // Add laborer
  const handleAddLaborer = (e) => {
    e.preventDefault();
    if (!laborerForm.name) return;
    setLaborers([...laborers, { id: Date.now().toString(), name: laborerForm.name, contact: laborerForm.contact, assignments: [] }]);
    setLaborerForm({ name: '', contact: '' });
  };

  // Add assignment
  const handleAddAssignment = (e) => {
    e.preventDefault();
    if (!assignmentForm.laborerId || !assignmentForm.salaryAmount) return;
    // If laborer already has an active assignment, ask before inactivating
    const target = laborers.find(l => l.id === assignmentForm.laborerId);
    if (target && (target.assignments || []).some(a => a.active)) {
      const proceed = window.confirm('This laborer has an active assignment. Inactivate previous assignment and add the new one? Click OK to proceed or Cancel to abort.');
      if (!proceed) return;
    }
    setLaborers(laborers.map(l => {
      if (l.id === assignmentForm.laborerId) {
        // Inactivate existing active assignment if present
        const today = new Date().toISOString().slice(0, 10);
        // Only set endDate to today if it is not already set (don't overwrite existing endDate)
        let updatedAssignments = (l.assignments || []).map(a => a.active ? { ...a, active: false, endDate: a.endDate ? a.endDate : today } : a);
        // Normalize end date to YYYY-MM-DD (empty for fixed-per-acre)
        const endIso = assignmentForm.salaryType === 'fixed-per-acre' || !assignmentForm.endDate
          ? ''
          : assignmentForm.endDate;
        const startIso = assignmentForm.startDate ? assignmentForm.startDate : today;
        const newAssign = {
          id: Date.now().toString(),
          salaryType: assignmentForm.salaryType,
          salaryAmount: parseFloat(assignmentForm.salaryAmount),
          startDate: startIso,
          endDate: endIso,
          active: true
        };
        return { ...l, assignments: [...updatedAssignments, newAssign] };
      }
      return l;
    }));
    setAssignmentForm({ laborerId: '', salaryType: 'monthly', salaryAmount: '', startDate: todayStr, endDate: '' });
  };

  // Add transaction
  const handleAddTransaction = (e) => {
    e.preventDefault();
    if (!transactionForm.assignmentId || !transactionForm.amount) return;
    // find the laborer for the assignment
    const found = laborers.find(l => (l.assignments || []).some(a => a.id === transactionForm.assignmentId));
    if (!found) return;
    setTransactions([...transactions, {
      id: Date.now().toString(),
      assignmentId: transactionForm.assignmentId,
      laborerId: found.id,
      type: transactionForm.type,
      amount: parseFloat(transactionForm.amount),
      date: transactionForm.date || new Date().toISOString(),
      note: transactionForm.note
    }]);
    setTransactionForm({ assignmentId: '', type: 'debit', amount: '', date: new Date().toISOString(), note: '' });
  };

  // Edit/save assignment (only endDate/active changes allowed here)
  const saveEditedAssignment = (laborerId, assignmentId) => {
    // validate date value (if present) and keep as YYYY-MM-DD
    let normalizedEnd = '';
    if (editAssignmentForm.endDate) {
      // editAssignmentForm.endDate comes from <input type="date"> as YYYY-MM-DD
      const raw = editAssignmentForm.endDate;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
        const d = new Date(raw);
        if (isNaN(d.getTime())) {
          window.alert('Please provide a valid end date in YYYY-MM-DD format.');
          return;
        }
        normalizedEnd = d.toISOString().slice(0,10);
      } else {
        normalizedEnd = raw;
      }
    }
    setLaborers(laborers.map(l => {
      if (l.id === laborerId) {
        return { ...l, assignments: l.assignments.map(a => a.id === assignmentId ? { ...a, endDate: normalizedEnd, active: editAssignmentForm.active } : a) };
      }
      return l;
    }));
    setEditingAssignmentId(null);
  };

  // Transaction edit/save
  const handleSaveTransaction = (e) => {
    e.preventDefault();
    // if assignmentId changed, update laborerId to match
    const updated = transactions.map(t => {
      if (t.id !== editingTransactionId) return t;
      const updatedTx = { ...t, ...editTransactionForm, amount: parseFloat(editTransactionForm.amount) };
      if (editTransactionForm.assignmentId) {
        const found = laborers.find(l => (l.assignments || []).some(a => a.id === editTransactionForm.assignmentId));
        if (found) updatedTx.laborerId = found.id;
      }
      return updatedTx;
    });
    setTransactions(updated);
    setEditingTransactionId(null);
  };

  const handleDeleteTransaction = (id) => setTransactions(transactions.filter(t => t.id !== id));

  const getBalance = (laborerId, assignment) => {
    // Compute earned based on this assignment
    if (!assignment) return 0;
    let earned = 0;
    if (assignment.salaryType === 'monthly') {
      // Prorate monthly salary by days worked per month.
      const start = assignment.startDate ? toLocalDate(assignment.startDate) : null;
      const end = assignment.endDate ? toLocalDate(assignment.endDate) : new Date();
      if (!start) return 0;
      // Sum prorated amount for each overlapping month
      let s = new Date(start.getFullYear(), start.getMonth(), start.getDate());
      const e = new Date(end.getFullYear(), end.getMonth(), end.getDate());
      const msPerDay = 24 * 60 * 60 * 1000;
      while (s <= e) {
        const year = s.getFullYear();
        const month = s.getMonth();
        const monthStart = new Date(year, month, 1);
        const monthEnd = new Date(year, month + 1, 0);
        const segStart = s > monthStart ? s : monthStart;
        const segEnd = e < monthEnd ? e : monthEnd;
        const daysInMonth = monthEnd.getDate();
        const daysWorked = Math.round((segEnd - segStart) / msPerDay) + 1;
        earned += (assignment.salaryAmount / daysInMonth) * daysWorked;
        // move s to first day of next month
        s = new Date(year, month + 1, 1);
      }
    } else if (assignment.salaryType === 'per-day') {
      const start = assignment.startDate ? toLocalDate(assignment.startDate) : null;
      const end = assignment.endDate ? toLocalDate(assignment.endDate) : new Date();
      if (!start) return 0;
      const days = Math.max(Math.ceil((end - start) / (1000 * 60 * 60 * 24)) + 1, 1);
      earned = days * assignment.salaryAmount;
    } else if (assignment.salaryType === 'fixed-per-acre') {
      earned = assignment.salaryAmount;
    }
    const txs = transactions.filter(t => t.laborerId === laborerId);
    const credit = txs.filter(t => t.type === 'credit').reduce((s, t) => s + t.amount, 0);
    const debit = txs.filter(t => t.type === 'debit').reduce((s, t) => s + t.amount, 0);
    // Balance = earned + credits - debits
    return Math.round((earned + credit - debit) * 100) / 100;
  };

  // Compute earned amount for an assignment (without subtracting debits)
  const getEarned = (assignment) => {
    if (!assignment) return 0;
    let earned = 0;
    if (assignment.salaryType === 'monthly') {
      // Prorate monthly salary by days worked per month (handles cross-month ranges)
      const start = assignment.startDate ? toLocalDate(assignment.startDate) : null;
      const end = assignment.endDate ? toLocalDate(assignment.endDate) : new Date();
      if (!start) return 0;
      let s = new Date(start.getFullYear(), start.getMonth(), start.getDate());
      const e = new Date(end.getFullYear(), end.getMonth(), end.getDate());
      const msPerDay = 24 * 60 * 60 * 1000;
      while (s <= e) {
        const year = s.getFullYear();
        const month = s.getMonth();
        const monthStart = new Date(year, month, 1);
        const monthEnd = new Date(year, month + 1, 0);
        const segStart = s > monthStart ? s : monthStart;
        const segEnd = e < monthEnd ? e : monthEnd;
        const daysInMonth = monthEnd.getDate();
        const daysWorked = Math.round((segEnd - segStart) / msPerDay) + 1;
        earned += (assignment.salaryAmount / daysInMonth) * daysWorked;
        s = new Date(year, month + 1, 1);
      }
    } else if (assignment.salaryType === 'per-day') {
      const start = assignment.startDate ? toLocalDate(assignment.startDate) : null;
      const end = assignment.endDate ? toLocalDate(assignment.endDate) : new Date();
      if (!start) return 0;
      const days = Math.max(Math.ceil((end - start) / (1000 * 60 * 60 * 24)) + 1, 1);
      earned = days * assignment.salaryAmount;
    } else if (assignment.salaryType === 'fixed-per-acre') {
      earned = assignment.salaryAmount;
    }
    return Math.round(earned * 100) / 100;
  };

  const getDaysWorked = (assignment) => {
    if (!assignment || !assignment.startDate) return 0;
    const start = toLocalDate(assignment.startDate);
    const end = assignment.endDate ? toLocalDate(assignment.endDate) : new Date();
    const msPerDay = 24 * 60 * 60 * 1000;
    const days = Math.max(Math.ceil((end - start) / msPerDay) + 1, 1);
    return days;
  };

  return (
    <div className="app-bg">
      <div className="d-flex justify-content-center align-items-center min-vh-100">
        <div className="app-card container py-4">
      <h1 className="mb-4 text-center">Labor Debit/Credit Tracker</h1>

      <ul className="nav nav-tabs mb-4" role="tablist">
        <li className="nav-item" role="presentation">
          <button className={`nav-link${activeTab === 'labor' ? ' active' : ''}`} onClick={() => setActiveTab('labor')}>Add Labor Details</button>
        </li>
        <li className="nav-item" role="presentation">
          <button className={`nav-link${activeTab === 'assignment' ? ' active' : ''}`} onClick={() => setActiveTab('assignment')}>Assignments</button>
        </li>
        <li className="nav-item" role="presentation">
          <button className={`nav-link${activeTab === 'transaction' ? ' active' : ''}`} onClick={() => setActiveTab('transaction')}>Transactions</button>
        </li>
      </ul>

      {activeTab === 'labor' && (
        <div className="tab-pane active">
          <h4>Add Labor Details</h4>
          <form onSubmit={handleAddLaborer} className="row g-2 align-items-end mb-4">
            <div className="col-md-4">
              <input className="form-control" placeholder="Name" value={laborerForm.name} onChange={e => setLaborerForm(f => ({ ...f, name: e.target.value }))} required />
            </div>
            <div className="col-md-4">
              <input className="form-control" placeholder="Phone Number" value={laborerForm.contact} onChange={e => setLaborerForm(f => ({ ...f, contact: e.target.value }))} />
            </div>
            <div className="col-md-4">
              <button type="submit" className="btn btn-primary">Add Labor</button>
            </div>
          </form>

          <h4>Existing Laborers</h4>
          <div className="table-responsive">
            <table className="table table-bordered table-striped">
              <thead className="table-dark">
                <tr>
                  <th>Name</th>
                  <th>Contact</th>
                  <th>Assignments</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {laborers.map(l => (
                  <tr key={l.id}>
                    <td>{l.name}</td>
                    <td>
                      {editingLaborerId === l.id ? (
                        <input className="form-control form-control-sm" value={editLaborerForm.contact} onChange={e => setEditLaborerForm({ contact: e.target.value })} />
                      ) : (
                        (l.contact || 'N/A')
                      )}
                    </td>
                    <td>{(l.assignments || []).length}</td>
                    <td>
                      {editingLaborerId === l.id ? (
                        <>
                          <button className="btn btn-success btn-sm me-2" onClick={() => {
                            // Save
                            setLaborers(laborers.map(x => x.id === l.id ? { ...x, contact: editLaborerForm.contact } : x));
                            setEditingLaborerId(null);
                          }}>Save</button>
                          <button className="btn btn-secondary btn-sm" onClick={() => setEditingLaborerId(null)}>Cancel</button>
                        </>
                      ) : (
                        <button className="btn btn-outline-primary btn-sm" onClick={() => { setEditingLaborerId(l.id); setEditLaborerForm({ contact: l.contact || '' }); }}>Edit</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'assignment' && (
        <div className="tab-pane active">
          <h4>Add New Assignment</h4>
          <form onSubmit={handleAddAssignment} className="row g-2 align-items-end mb-4">
            <div className="col-md-3">
              <label className="form-label small text-muted">Labor</label>
              <select className="form-select" value={assignmentForm.laborerId} onChange={e => setAssignmentForm(f => ({ ...f, laborerId: e.target.value }))} required>
                <option value="">Select Labor</option>
                {laborers.map(l => (
                  <option key={l.id} value={l.id}>{l.name}</option>
                ))}
              </select>
            </div>
            <div className="col-md-2">
              <label className="form-label small text-muted">Type</label>
              <select className="form-select" value={assignmentForm.salaryType} onChange={e => setAssignmentForm(f => ({ ...f, salaryType: e.target.value, endDate: e.target.value === 'fixed-per-acre' ? '' : f.endDate }))}>
                <option value="monthly">Monthly</option>
                <option value="per-day">Per Day</option>
                <option value="fixed-per-acre">Fixed Per Acre</option>
              </select>
            </div>
            <div className="col-md-2">
              <label className="form-label small text-muted">Salary Amount</label>
              <input
                className="form-control"
                type="number"
                step="0.01"
                min="0"
                inputMode="decimal"
                placeholder="0.00"
                value={assignmentForm.salaryAmount}
                onKeyDown={e => { if (['e','E','+','-'].includes(e.key)) e.preventDefault(); }}
                onChange={e => setAssignmentForm(f => ({ ...f, salaryAmount: e.target.value }))}
                required
              />
            </div>
            <div className="col-md-2">
              <label className="form-label small text-muted">Start Date</label>
              <input className="form-control" type="date" value={assignmentForm.startDate} onChange={e => setAssignmentForm(f => ({ ...f, startDate: e.target.value }))} />
            </div>
            <div className="col-md-2">
              <label className="form-label small text-muted">End Date</label>
              <input className="form-control" type="date" value={assignmentForm.endDate} onChange={e => setAssignmentForm(f => ({ ...f, endDate: e.target.value }))} disabled={assignmentForm.salaryType === 'fixed-per-acre'} />
            </div>
            <div className="col-md-1 d-grid">
              <button type="submit" className="btn btn-primary btn-lg">Add</button>
            </div>
          </form>

          <h4>Laborers & Assignments</h4>
          <div className="table-responsive">
            <table className="table table-bordered table-striped">
              <thead className="table-dark">
                <tr>
                  <th>Name</th>
                  <th>Phone</th>
                  <th>Type</th>
                  <th>Salary</th>
                  <th>Start</th>
                  <th>End</th>
                  <th>Days</th>
                  <th>Status</th>
                  <th>Earned</th>
                  <th>Balance</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {laborers.flatMap(l => {
                  if (!l.assignments || l.assignments.length === 0) {
                    return [{ key: l.id, row: (
                      <tr key={l.id}>
                        <td>{l.name}</td>
                        <td>{l.contact || 'N/A'}</td>
                        <td colSpan={6}>No assignments</td>
                      </tr>
                    ) }];
                  }
                  return l.assignments.map(a => ({ row: (
                    <tr key={a.id}>
                      <td>{l.name}</td>
                      <td>{l.contact || 'N/A'}</td>
                      <td>{a.salaryType}</td>
                      <td>{`₹${a.salaryAmount} ${a.salaryType === 'monthly' ? '/month' : a.salaryType === 'per-day' ? '/day' : '/fixed'}`}</td>
                      <td>{displayDate(a.startDate)}</td>
                      <td>
                        {editingAssignmentId === a.id ? (
                          <input type="date" className="form-control form-control-sm" value={editAssignmentForm.endDate || ''} onChange={e => setEditAssignmentForm(f => ({ ...f, endDate: e.target.value }))} />
                        ) : (
                          displayDate(a.endDate)
                        )}
                      </td>
                      <td>{getDaysWorked(a)}</td>
                      <td>
                        {editingAssignmentId === a.id ? (
                          a.active ? (
                            <select className="form-select form-select-sm" style={{width: '120px'}} value={editAssignmentForm.active ? 'active' : 'inactive'} onChange={e => setEditAssignmentForm(f => ({ ...f, active: e.target.value === 'active' }))}>
                              <option value="active">Active</option>
                              <option value="inactive">Inactive</option>
                            </select>
                          ) : (
                            'Inactive'
                          )
                        ) : (
                          a.active ? 'Active' : 'Inactive'
                        )}
                      </td>
                      <td>₹{getEarned(a)}</td>
                      <td>₹{getBalance(l.id, a)}</td>
                      <td>
                        {editingAssignmentId === a.id ? (
                          <>
                            <button className="btn btn-success btn-sm me-2" onClick={() => saveEditedAssignment(l.id, a.id)}>Save</button>
                            <button className="btn btn-secondary btn-sm" onClick={() => setEditingAssignmentId(null)}>Cancel</button>
                          </>
                        ) : (
                          <button className="btn btn-warning btn-sm" onClick={() => {
                            const isoEnd = a.endDate ? new Date(a.endDate).toISOString().slice(0,10) : '';
                            setEditingAssignmentId(a.id);
                            setEditAssignmentForm({ endDate: isoEnd, active: a.active });
                          }}>Edit</button>
                        )}
                      </td>
                    </tr>
                  ) }));
                }).map(item => item.row ? item.row : item)}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'transaction' && (
        <div className="tab-pane active">
          <h4>Add Transaction</h4>
          <form onSubmit={handleAddTransaction} className="row g-2 align-items-end mb-4">
            <div className="col-md-4">
              <label className="form-label small text-muted">Assignment</label>
              <select className="form-select" value={transactionForm.assignmentId} onChange={e => setTransactionForm(f => ({ ...f, assignmentId: e.target.value }))} required>
                <option value="">Select Assignment</option>
                {laborers.flatMap(l => (l.assignments || []).filter(a => a.active).map(a => ({ labName: l.name, assign: a }))).map(({ labName, assign }) => (
                  <option key={assign.id} value={assign.id}>{`${labName} - ${displayDate(assign.startDate)}`}</option>
                ))}
              </select>
            </div>
            <div className="col-md-2">
              <select className="form-select" value={transactionForm.type} onChange={e => setTransactionForm(f => ({ ...f, type: e.target.value }))}>
                <option value="credit">Credit</option>
                <option value="debit">Debit</option>
              </select>
            </div>
            <div className="col-md-2">
              <input className="form-control" type="number" placeholder="Amount" value={transactionForm.amount} onChange={e => setTransactionForm(f => ({ ...f, amount: e.target.value }))} required />
            </div>
            <div className="col-md-2">
              <input className="form-control" type="date" value={transactionForm.date ? transactionForm.date.slice(0,10) : ''} onChange={e => setTransactionForm(f => ({ ...f, date: new Date(e.target.value).toISOString() }))} required />
            </div>
            <div className="col-md-2">
              <input className="form-control" placeholder="Note" value={transactionForm.note} onChange={e => setTransactionForm(f => ({ ...f, note: e.target.value }))} />
            </div>
            <div className="col-md-1">
              <button type="submit" className="btn btn-primary">Add Transaction</button>
            </div>
          </form>

          <h4>Transactions</h4>
          <div className="table-responsive">
            <table className="table table-bordered table-striped">
              <thead className="table-dark">
                <tr>
                  <th>Laborer</th>
                  <th>Type</th>
                  <th>Amount</th>
                  <th>Date</th>
                  <th>Note</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map(t => {
                  // Prefer assignment-based lookup; fall back to laborer-only transactions
                  let l = null;
                  let assign = null;
                  if (t.assignmentId) {
                    for (const lab of laborers) {
                      const a = (lab.assignments || []).find(x => x.id === t.assignmentId);
                      if (a) { l = lab; assign = a; break; }
                    }
                  } else if (t.laborerId) {
                    l = laborers.find(x => x.id === t.laborerId) || null;
                  }
                  return (
                    <tr key={t.id}>
                      <td>{l ? l.name : 'Unknown'}</td>
                      <td>{t.type}</td>
                      <td>₹{t.amount}</td>
                      <td>{t.date ? new Date(t.date).toLocaleDateString() : ''}</td>
                      <td>{t.note}</td>
                      <td>
                        {editingTransactionId === t.id ? (
                          <form onSubmit={handleSaveTransaction} className="d-flex gap-2">
                            <select className="form-select" value={editTransactionForm.assignmentId || ''} onChange={e => setEditTransactionForm(f => ({ ...f, assignmentId: e.target.value }))} required>
                              <option value="">Select Assignment</option>
                              {laborers.flatMap(lab => (lab.assignments || []).map(a => ({ labName: lab.name, assign: a }))).map(({ labName, assign }) => (
                                <option key={assign.id} value={assign.id}>{`${labName} - ${displayDate(assign.startDate)}`}</option>
                              ))}
                            </select>
                            <select className="form-select" value={editTransactionForm.type} onChange={e => setEditTransactionForm(f => ({ ...f, type: e.target.value }))}>
                              <option value="credit">Credit</option>
                              <option value="debit">Debit</option>
                            </select>
                            <input className="form-control" type="number" value={editTransactionForm.amount} onChange={e => setEditTransactionForm(f => ({ ...f, amount: e.target.value }))} required />
                            <input className="form-control" value={editTransactionForm.note} onChange={e => setEditTransactionForm(f => ({ ...f, note: e.target.value }))} />
                            <button type="submit" className="btn btn-success">Save</button>
                            <button type="button" className="btn btn-secondary" onClick={() => setEditingTransactionId(null)}>Cancel</button>
                          </form>
                        ) : (
                          <>
                            <button className="btn btn-warning btn-sm me-2" onClick={() => {
                              setEditingTransactionId(t.id);
                              setEditTransactionForm({ assignmentId: t.assignmentId || '', type: t.type, amount: t.amount, note: t.note });
                            }}>Edit</button>
                            <button className="btn btn-danger btn-sm" onClick={() => handleDeleteTransaction(t.id)}>Delete</button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

        </div>
      </div>
    </div>
  );
}

export default App;
