# Generated from shared/fleetClasses.json by `npm run generate`. Do not edit.
import json

FLEET = json.loads(r'''
{
  "reserveHours": {
    "value": 0.75,
    "source": "representative"
  },
  "classes": {
    "NCU-S": {
      "name": "Notional Cargo UAS - Small",
      "description": "Notional small cargo unmanned aircraft",
      "maxPayloadLbs": {
        "value": 300,
        "source": "representative"
      },
      "rangeCurve": [
        {
          "payloadLbs": 0,
          "rangeNm": 200,
          "source": "representative"
        },
        {
          "payloadLbs": 300,
          "rangeNm": 100,
          "source": "representative"
        }
      ],
      "cruiseKts": {
        "value": 85,
        "source": "representative"
      },
      "burnLbsPerNm": {
        "value": 0.5,
        "source": "representative"
      },
      "maxVolumeCuFt": {
        "value": 20,
        "source": "representative"
      },
      "maxJmic": {
        "value": 0,
        "source": "representative"
      },
      "verticalLanding": {
        "value": true,
        "source": "representative"
      },
      "minRunwayFt": {
        "value": null,
        "source": "representative"
      },
      "deliveryMethods": {
        "value": [
          "VTOL_LAND_UNLOAD",
          "LOW_ALTITUDE_AIRDROP"
        ],
        "source": "representative"
      }
    },
    "NCU-M": {
      "name": "Notional Cargo UAS - Medium",
      "description": "Notional medium cargo unmanned aircraft",
      "maxPayloadLbs": {
        "value": 2000,
        "source": "representative"
      },
      "rangeCurve": [
        {
          "payloadLbs": 0,
          "rangeNm": 1300,
          "source": "representative"
        },
        {
          "payloadLbs": 1000,
          "rangeNm": 750,
          "source": "representative"
        },
        {
          "payloadLbs": 2000,
          "rangeNm": 250,
          "source": "representative"
        }
      ],
      "cruiseKts": {
        "value": 175,
        "source": "representative"
      },
      "burnLbsPerNm": {
        "value": 0.7686,
        "source": "representative"
      },
      "maxVolumeCuFt": {
        "value": 250,
        "source": "representative"
      },
      "maxJmic": {
        "value": 3,
        "source": "representative"
      },
      "verticalLanding": {
        "value": true,
        "source": "representative"
      },
      "minRunwayFt": {
        "value": 3000,
        "source": "representative"
      },
      "deliveryMethods": {
        "value": [
          "VTOL_LAND_UNLOAD",
          "CTOL_RUNWAY_UNLOAD",
          "LOW_ALTITUDE_AIRDROP",
          "SLING_LOAD_RELEASE",
          "HOVER_POWER_SUPPORT"
        ],
        "source": "representative"
      }
    },
    "NCU-L": {
      "name": "Notional Cargo UAS - Large",
      "description": "Notional unmanned aircraft with representative C-130-class performance; not an existing C-130 variant",
      "maxPayloadLbs": {
        "value": 42000,
        "source": "https://www.af.mil/About-Us/Fact-Sheets/Display/Article/1555054/c-130-hercules/",
        "verified": false,
        "note": "C-130J; other sources list 44,000 lb"
      },
      "rangeCurve": [
        {
          "payloadLbs": 0,
          "rangeNm": 2400,
          "source": "representative"
        },
        {
          "payloadLbs": 35000,
          "rangeNm": 1600,
          "source": "https://www.af.mil/About-Us/Fact-Sheets/Display/Article/1555054/c-130-hercules/",
          "verified": false,
          "note": "C-130J; other sheets list 1,800 nm at maximum normal payload"
        },
        {
          "payloadLbs": 42000,
          "rangeNm": 1000,
          "source": "representative"
        }
      ],
      "cruiseKts": {
        "value": 356,
        "source": "https://www.af.mil/About-Us/Fact-Sheets/Display/Article/1555054/c-130-hercules/",
        "verified": false,
        "note": "Listed for the C-130J-30"
      },
      "burnLbsPerNm": {
        "value": 14,
        "source": "representative"
      },
      "maxVolumeCuFt": {
        "value": 2700,
        "source": "representative"
      },
      "maxJmic": {
        "value": 24,
        "source": "https://www.lockheedmartin.com/content/dam/lockheed-martin/aero/documents/C-130FastFacts/May2023C130JFastFacts.pdf",
        "verified": false,
        "note": "6 pallet positions from the source; 4 JMIC per pallet is representative"
      },
      "verticalLanding": {
        "value": false,
        "source": "representative"
      },
      "minRunwayFt": {
        "value": 3000,
        "source": "https://www.wbdg.org/node/1166",
        "verified": false,
        "note": "C-130 landing zone minimum, citing UFC 3-260-01; read from a search summary"
      },
      "deliveryMethods": {
        "value": [
          "CTOL_RUNWAY_UNLOAD",
          "LOW_ALTITUDE_AIRDROP"
        ],
        "source": "representative"
      }
    }
  }
}
''')
