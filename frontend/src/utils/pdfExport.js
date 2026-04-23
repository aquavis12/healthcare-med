import { jsPDF } from 'jspdf'

export function exportClinicalSummaryToPDF(patient, insight) {
  const doc = new jsPDF()
  const pageWidth = doc.internal.pageSize.getWidth()
  const margin = 20
  let y = 20

  // Header
  doc.setFontSize(20)
  doc.setFont(undefined, 'bold')
  doc.text('Clinical Summary Report', margin, y)
  y += 10

  doc.setFontSize(10)
  doc.setFont(undefined, 'normal')
  doc.setTextColor(100)
  doc.text(`Generated: ${new Date().toLocaleString()}`, margin, y)
  y += 15

  // Patient Info
  doc.setFontSize(14)
  doc.setFont(undefined, 'bold')
  doc.setTextColor(0)
  doc.text('Patient Information', margin, y)
  y += 8

  doc.setFontSize(10)
  doc.setFont(undefined, 'normal')
  const patientInfo = [
    `Name: ${patient?.name || 'N/A'}`,
    `MRN: ${patient?.mrn || 'N/A'}`,
    `Age: ${patient?.age || 'N/A'}  Gender: ${patient?.gender || 'N/A'}`,
    `Ward: ${patient?.ward || 'N/A'}`,
    `Physician: ${patient?.primaryPhysician || 'N/A'}`,
  ]
  patientInfo.forEach(line => {
    doc.text(line, margin, y)
    y += 6
  })
  y += 5

  // Known Conditions
  if (patient?.conditions?.length > 0) {
    doc.setFontSize(12)
    doc.setFont(undefined, 'bold')
    doc.text('Known Conditions', margin, y)
    y += 6
    doc.setFontSize(10)
    doc.setFont(undefined, 'normal')
    patient.conditions.forEach(condition => {
      doc.text(`• ${condition}`, margin + 5, y)
      y += 5
    })
    y += 5
  }

  if (!insight) {
    doc.save(`clinical-summary-${patient?.mrn || 'patient'}.pdf`)
    return
  }

  const data = insight.insight || {}

  // Clinical Summary
  if (data.summary) {
    doc.setFontSize(12)
    doc.setFont(undefined, 'bold')
    doc.text('AI Clinical Summary', margin, y)
    y += 6
    doc.setFontSize(10)
    doc.setFont(undefined, 'normal')
    const summaryLines = doc.splitTextToSize(data.summary, pageWidth - 2 * margin)
    summaryLines.forEach(line => {
      if (y > 270) {
        doc.addPage()
        y = 20
      }
      doc.text(line, margin, y)
      y += 5
    })
    y += 5
  }

  // Risk Flags
  if (data.riskFlags?.length > 0) {
    if (y > 240) {
      doc.addPage()
      y = 20
    }
    doc.setFontSize(12)
    doc.setFont(undefined, 'bold')
    doc.text('Risk Flags', margin, y)
    y += 6
    doc.setFontSize(10)
    data.riskFlags.forEach(risk => {
      if (y > 270) {
        doc.addPage()
        y = 20
      }
      doc.setFont(undefined, 'bold')
      doc.setTextColor(risk.severity === 'HIGH' ? 200 : 100, 0, 0)
      doc.text(`[${risk.severity}] ${risk.flag}`, margin + 5, y)
      y += 5
      doc.setFont(undefined, 'normal')
      doc.setTextColor(0)
      const rationaleLines = doc.splitTextToSize(risk.rationale, pageWidth - 2 * margin - 10)
      rationaleLines.forEach(line => {
        if (y > 270) {
          doc.addPage()
          y = 20
        }
        doc.text(line, margin + 10, y)
        y += 5
      })
      y += 2
    })
    y += 5
  }

  // Recommended Actions
  if (data.recommendedActions?.length > 0) {
    if (y > 240) {
      doc.addPage()
      y = 20
    }
    doc.setFontSize(12)
    doc.setFont(undefined, 'bold')
    doc.setTextColor(0)
    doc.text('Recommended Actions', margin, y)
    y += 6
    doc.setFontSize(10)
    data.recommendedActions.forEach(action => {
      if (y > 270) {
        doc.addPage()
        y = 20
      }
      doc.setFont(undefined, 'bold')
      doc.text(`[${action.priority}]`, margin + 5, y)
      doc.setFont(undefined, 'normal')
      const actionLines = doc.splitTextToSize(action.action, pageWidth - 2 * margin - 20)
      actionLines.forEach((line, idx) => {
        if (y > 270) {
          doc.addPage()
          y = 20
        }
        doc.text(line, margin + (idx === 0 ? 25 : 10), y)
        if (idx < actionLines.length - 1) y += 5
      })
      y += 7
    })
    y += 5
  }

  // Dietary Recommendations
  if (data.dietaryRecommendations?.length > 0) {
    if (y > 240) {
      doc.addPage()
      y = 20
    }
    doc.setFontSize(12)
    doc.setFont(undefined, 'bold')
    doc.setTextColor(0)
    doc.text('Dietary Recommendations', margin, y)
    y += 6
    doc.setFontSize(10)
    data.dietaryRecommendations.forEach(diet => {
      if (y > 270) {
        doc.addPage()
        y = 20
      }
      doc.setFont(undefined, 'bold')
      doc.setTextColor(34, 197, 94)
      doc.text(`[${diet.priority}] ${diet.recommendation}`, margin + 5, y)
      y += 5
      doc.setFont(undefined, 'normal')
      doc.setTextColor(0)
      const rationaleLines = doc.splitTextToSize(diet.rationale, pageWidth - 2 * margin - 10)
      rationaleLines.forEach(line => {
        if (y > 270) {
          doc.addPage()
          y = 20
        }
        doc.text(line, margin + 10, y)
        y += 5
      })
      y += 2
    })
    y += 5
  }

  // Medication Review
  if (data.medicationReview?.concerns?.length > 0) {
    if (y > 240) {
      doc.addPage()
      y = 20
    }
    doc.setFontSize(12)
    doc.setFont(undefined, 'bold')
    doc.text(`Medication Review (${data.medicationReview.totalMedications} medications)`, margin, y)
    y += 6
    doc.setFontSize(10)
    doc.setFont(undefined, 'normal')
    data.medicationReview.concerns.forEach(concern => {
      if (y > 270) {
        doc.addPage()
        y = 20
      }
      doc.text(`⚠ ${concern}`, margin + 5, y)
      y += 5
    })
    y += 5
  }

  // Differential Considerations
  if (data.differentialConsiderations?.length > 0) {
    if (y > 240) {
      doc.addPage()
      y = 20
    }
    doc.setFontSize(12)
    doc.setFont(undefined, 'bold')
    doc.text('Differential Considerations', margin, y)
    y += 6
    doc.setFontSize(10)
    doc.setFont(undefined, 'normal')
    data.differentialConsiderations.forEach(diff => {
      if (y > 270) {
        doc.addPage()
        y = 20
      }
      doc.text(`• ${diff}`, margin + 5, y)
      y += 5
    })
  }

  // Footer
  doc.setFontSize(8)
  doc.setTextColor(150)
  const pageCount = doc.internal.getNumberOfPages()
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i)
    doc.text(
      `Page ${i} of ${pageCount} | Analyzed ${insight.documentsAnalyzed} document(s) | ${new Date(insight.createdAt).toLocaleString()}`,
      margin,
      doc.internal.pageSize.getHeight() - 10
    )
  }

  doc.save(`clinical-summary-${patient?.mrn || 'patient'}-${new Date().toISOString().split('T')[0]}.pdf`)
}
